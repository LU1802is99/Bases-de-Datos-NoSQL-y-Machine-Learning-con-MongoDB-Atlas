"""
Sistema de Soporte a la Toma de Decisiones (DSS) - Modelo Supervisado
Articulado con Taller_nosql.ipynb (modelo_taller.joblib) y MongoDB Atlas.
"""

import joblib
import numpy as np
import pandas as pd
import plotly.express as px
import streamlit as st
from pymongo import MongoClient
from pymongo.errors import PyMongoError

# ==============================================================================
# CONFIGURACIÓN DE PÁGINA Y CONSTANTES
# ==============================================================================
st.set_page_config(
    page_title="DSS E-Commerce | Predicción Supervisada de Pedidos",
    page_icon="🛒",
    layout="wide",
    initial_sidebar_state="expanded",
)

MONGO_URI = "mongodb+srv://estudiante_taller:claseIA@cluster0.wrt7oj0.mongodb.net/"
DB_NAME = "ecommerce_taller"
COLLECTION_NAME = "ordenes"
MODEL_PATH = "modelo_taller.joblib"

CANALES_VENTA = ["Web", "Mobile", "Store"]
METODOS_PAGO = ["Tarjeta", "PSE", "Efectivo", "TC", "tarjeta_credito", "pse"]


# ==============================================================================
# FUNCIONES DE CARGA Y PREPROCESAMIENTO
# ==============================================================================
@st.cache_resource
def cargar_artefacto(path: str = MODEL_PATH) -> dict | None:
    """Carga el modelo supervisado y los objetos de preprocesamiento desde disco."""
    try:
        return joblib.load(path)
    except FileNotFoundError:
        return None


@st.cache_data(ttl=300)
def cargar_ordenes_mongodb() -> pd.DataFrame:
    """Extrae los documentos de la colección 'ordenes' en MongoDB Atlas."""
    client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=8000)
    db = client[DB_NAME]
    registros = list(db[COLLECTION_NAME].find({}))
    client.close()
    if not registros:
        return pd.DataFrame()
    return pd.DataFrame(registros)


def construir_matriz_caracteristicas(
    df_base: pd.DataFrame, encoder_columns: list[str], scaler, target_column: str
) -> pd.DataFrame:
    """
    Alinea un DataFrame crudo (con canal_venta, metodo_pago y métricas numéricas)
    a las columnas codificadas y escaladas que espera modelo_taller.joblib.
    """
    feature_cols = [c for c in encoder_columns if c != target_column]
    X = pd.DataFrame(0.0, index=df_base.index, columns=feature_cols)

    for col in ["tiempo_entrega_dias", "total_orden", "mes_orden", "cantidad_items", "tiene_resena"]:
        if col in X.columns and col in df_base.columns:
            X[col] = pd.to_numeric(df_base[col], errors="coerce").fillna(0.0)

    if "canal_venta" in df_base.columns:
        for canal in df_base["canal_venta"].dropna().unique():
            dummy_col = f"canal_venta_{canal}"
            if dummy_col in X.columns:
                X.loc[df_base["canal_venta"] == canal, dummy_col] = 1.0

    if "metodo_pago" in df_base.columns:
        for metodo in df_base["metodo_pago"].dropna().unique():
            dummy_col = f"metodo_pago_{metodo}"
            if dummy_col in X.columns:
                X.loc[df_base["metodo_pago"] == metodo, dummy_col] = 1.0

    num_cols = [c for c in scaler.feature_names_in_ if c in X.columns]
    if num_cols:
        X[num_cols] = scaler.transform(X[num_cols])

    return X


def preprocesar_lote_mongodb(df_raw: pd.DataFrame) -> pd.DataFrame:
    """Replica exactamente la limpieza e ingeniería de características de Taller_nosql.ipynb."""
    df = df_raw.copy()
    df["id_orden_ref"] = df["_id"].astype(str) if "_id" in df.columns else df.index.astype(str)
    df["mes_orden"] = pd.to_datetime(df.get("fecha_orden"), errors="coerce").dt.month
    df["cantidad_items"] = df.get("items", pd.Series(dtype=object)).apply(
        lambda x: len(x) if isinstance(x, list) else 0
    )
    df["tiene_resena"] = (
        df["resena"].notnull().astype(int) if "resena" in df.columns else 0
    )

    for col in ["total_orden", "tiempo_entrega_dias", "mes_orden", "cantidad_items"]:
        df[col] = pd.to_numeric(df.get(col), errors="coerce")
        df[col] = df[col].fillna(df[col].median() if not df[col].dropna().empty else 0.0)

    for col in ["canal_venta", "metodo_pago", "estado"]:
        if col in df.columns:
            df[col] = df[col].fillna("Desconocido").astype(str)
        else:
            df[col] = "Desconocido"

    return df


def recomendar_accion(riesgo_no_entrega: float, umbral: float) -> str:
    """Genera una regla de decisión operativa según el riesgo combinado de Cancelación/Devolución."""
    if riesgo_no_entrega >= umbral + 0.10:
        return "🔴 Bloqueo Preventivo / Doble Validación (riesgo crítico)"
    if riesgo_no_entrega >= umbral:
        return "🟡 Revisión Manual y Confirmación Logística"
    return "🟢 Aprobación Automática (flujo estándar)"


# ==============================================================================
# INTERFAZ PRINCIPAL DEL DSS
# ==============================================================================
st.title("🛒 Entregable DSS — Predicción y Gestión del Estado de Pedidos")
st.caption(
    "Modelo Supervisado (`Taller_nosql.ipynb` → `modelo_taller.joblib`) | "
    "Fuente en vivo: MongoDB Atlas (`ecommerce_taller.ordenes`)"
)

artifact = cargar_artefacto()
if artifact is None:
    st.error(
        f"No se encontró `{MODEL_PATH}`. Ejecuta primero `Taller_nosql.ipynb` para entrenar y guardar el modelo."
    )
    st.stop()

model = artifact["model"]
scaler = artifact["scaler"]
encoder_columns = list(artifact["encoder_columns"])
target_column = artifact["target_column"]

# Barra lateral con parámetros de decisión
with st.sidebar:
    st.header("⚙️ Parámetros de Decisión")
    umbral_riesgo = st.slider(
        "Umbral de alerta (P(Cancelada) + P(Devuelta)):",
        min_value=0.40,
        max_value=0.90,
        value=0.65,
        step=0.05,
        help="Pedidos cuya probabilidad combinada de no entrega supere este umbral se marcan para intervención.",
    )
    st.markdown("---")
    st.markdown(f"**Modelo activo:** `{type(model).__name__}`")
    if hasattr(model, "classes_"):
        st.markdown(f"**Clases:** {', '.join(map(str, model.classes_))}")
    if st.button("🔄 Actualizar datos de Atlas"):
        cargar_ordenes_mongodb.clear()
        st.rerun()

# Cargar y puntuar datos en vivo de MongoDB Atlas
df_live = pd.DataFrame()
error_mongo = None
try:
    df_raw = cargar_ordenes_mongodb()
    if not df_raw.empty:
        df_live = preprocesar_lote_mongodb(df_raw)
        X_live = construir_matriz_caracteristicas(df_live, encoder_columns, scaler, target_column)
        df_live["estado_predicho"] = model.predict(X_live)
        if hasattr(model, "predict_proba"):
            probs_live = model.predict_proba(X_live)
            for idx_c, cls in enumerate(model.classes_):
                df_live[f"P_{cls}"] = probs_live[:, idx_c]
            df_live["riesgo_no_entrega"] = df_live.get("P_Cancelada", 0.0) + df_live.get("P_Devuelta", 0.0)
            df_live["accion_dss"] = df_live["riesgo_no_entrega"].apply(
                lambda r: recomendar_accion(r, umbral_riesgo)
            )
except PyMongoError as exc:
    error_mongo = str(exc)

# KPIs ejecutivos globales (si Atlas respondió)
if not df_live.empty:
    total_ord = len(df_live)
    pct_ent = (df_live["estado"] == "Entregada").mean() * 100
    pct_can = (df_live["estado"] == "Cancelada").mean() * 100
    pct_dev = (df_live["estado"] == "Devuelta").mean() * 100
    n_alerta = int((df_live.get("riesgo_no_entrega", pd.Series(0.0)) >= umbral_riesgo).sum())

    k1, k2, k3, k4, k5 = st.columns(5)
    k1.metric("Total Órdenes", f"{total_ord:,}")
    k2.metric("Tasa Entregada", f"{pct_ent:.1f}%")
    k3.metric("Tasa Cancelada", f"{pct_can:.1f}%")
    k4.metric("Tasa Devuelta", f"{pct_dev:.1f}%")
    k5.metric("Órdenes en Alerta DSS", f"{n_alerta:,}", f"{(n_alerta / total_ord * 100):.1f}% del lote")
elif error_mongo:
    st.warning(f"Modo offline parcial (sin conexión a MongoDB Atlas): {error_mongo}")

tab_sim, tab_mon, tab_riesgo = st.tabs(
    [
        "⚡ Simulador de Nueva Orden",
        "📊 Monitor Operativo (MongoDB Atlas)",
        "🚨 Cola de Prioridad y Riesgo",
    ]
)

# --- PESTAÑA 1: SIMULADOR EN TIEMPO REAL ---
with tab_sim:
    st.subheader("Evaluación Predictiva de una Nueva Orden")
    st.write(
        "Ingresa las características comerciales y logísticas del pedido; el sistema codifica "
        "automáticamente las variables categóricas, escala con `StandardScaler` y calcula las probabilidades por estado."
    )

    with st.form("form_prediccion_orden"):
        c1, c2, c3 = st.columns(3)
        canal_in = c1.selectbox("Canal de venta", options=CANALES_VENTA)
        metodo_in = c2.selectbox("Método de pago", options=METODOS_PAGO)
        total_in = c3.number_input("Total de la orden ($)", min_value=0.0, value=3875.0, step=50.0)

        c4, c5, c6, c7 = st.columns(4)
        entrega_in = c4.number_input("Tiempo entrega (días)", min_value=-10, max_value=180, value=30, step=1)
        items_in = c5.number_input("Cantidad de ítems", min_value=1, max_value=20, value=3, step=1)
        mes_in = c6.slider("Mes de la orden", min_value=1, max_value=12, value=6)
        resena_in = c7.selectbox(
            "¿Tiene reseña?", options=[1, 0], format_func=lambda v: "Sí (1)" if v == 1 else "No (0)"
        )

        submitted = st.form_submit_button("Predecir Estado y Decisión DSS", type="primary")

    if submitted:
        df_nuevo = pd.DataFrame(
            [
                {
                    "canal_venta": canal_in,
                    "metodo_pago": metodo_in,
                    "total_orden": total_in,
                    "tiempo_entrega_dias": entrega_in,
                    "cantidad_items": items_in,
                    "mes_orden": mes_in,
                    "tiene_resena": resena_in,
                }
            ]
        )
        X_nuevo = construir_matriz_caracteristicas(df_nuevo, encoder_columns, scaler, target_column)
        pred_clase = model.predict(X_nuevo)[0]

        r1, r2 = st.columns([1, 1.4])
        with r1:
            st.success(f"**Estado predicho más probable:** `{pred_clase}`")
            if hasattr(model, "predict_proba"):
                probs = model.predict_proba(X_nuevo)[0]
                df_probs = pd.DataFrame(
                    {"Estado": model.classes_, "Probabilidad": probs}
                ).sort_values("Probabilidad", ascending=False)
                df_probs["Probabilidad (%)"] = (df_probs["Probabilidad"] * 100).round(2)

                riesgo_comb = float(
                    df_probs.loc[df_probs["Estado"].isin(["Cancelada", "Devuelta"]), "Probabilidad"].sum()
                )
                st.metric("Riesgo combinado (Cancelada + Devuelta)", f"{riesgo_comb * 100:.1f}%")
                st.info(f"**Decisión sugerida:** {recomendar_accion(riesgo_comb, umbral_riesgo)}")
                st.dataframe(df_probs[["Estado", "Probabilidad (%)"]], hide_index=True)

        with r2:
            if hasattr(model, "predict_proba"):
                fig_prob = px.bar(
                    df_probs,
                    x="Estado",
                    y="Probabilidad (%)",
                    color="Estado",
                    color_discrete_map={
                        "Entregada": "#2E7D32",
                        "Devuelta": "#F9A825",
                        "Cancelada": "#C62828",
                    },
                    text="Probabilidad (%)",
                    title="Distribución de Probabilidades (`predict_proba`)",
                    height=360,
                )
                fig_prob.update_traces(texttemplate="%{text:.2f}%", textposition="outside")
                fig_prob.update_layout(yaxis_range=[0, 100], showlegend=False)
                st.plotly_chart(fig_prob)

# --- PESTAÑA 2: MONITOR OPERATIVO ---
with tab_mon:
    st.subheader("Comportamiento Histórico de Órdenes en MongoDB Atlas")
    if df_live.empty:
        st.info("No hay datos cargados desde MongoDB Atlas para mostrar el monitor.")
    else:
        g1, g2 = st.columns(2)
        with g1:
            resumen_canal = (
                df_live.groupby(["canal_venta", "estado"], as_index=False)
                .size()
                .rename(columns={"size": "ordenes"})
            )
            fig_canal = px.bar(
                resumen_canal,
                x="canal_venta",
                y="ordenes",
                color="estado",
                barmode="group",
                color_discrete_map={
                    "Entregada": "#2E7D32",
                    "Devuelta": "#F9A825",
                    "Cancelada": "#C62828",
                },
                title="Órdenes por Canal de Venta y Estado Real",
            )
            st.plotly_chart(fig_canal)

        with g2:
            resumen_pago = (
                df_live.groupby(["metodo_pago", "estado"], as_index=False)
                .size()
                .rename(columns={"size": "ordenes"})
            )
            fig_pago = px.bar(
                resumen_pago,
                x="metodo_pago",
                y="ordenes",
                color="estado",
                barmode="stack",
                color_discrete_map={
                    "Entregada": "#2E7D32",
                    "Devuelta": "#F9A825",
                    "Cancelada": "#C62828",
                },
                title="Distribución de Estados por Método de Pago",
            )
            st.plotly_chart(fig_pago)

        fig_disp = px.box(
            df_live,
            x="estado",
            y="total_orden",
            color="estado",
            color_discrete_map={
                "Entregada": "#2E7D32",
                "Devuelta": "#F9A825",
                "Cancelada": "#C62828",
            },
            title="Distribución del Monto de Orden ($) por Estado",
            height=380,
        )
        st.plotly_chart(fig_disp)

# --- PESTAÑA 3: COLA DE PRIORIDAD Y RIESGO ---
with tab_riesgo:
    st.subheader("Órdenes Priorizadas por Riesgo de No Entrega")
    if df_live.empty or "riesgo_no_entrega" not in df_live.columns:
        st.info("No hay puntuaciones disponibles en vivo.")
    else:
        f1, f2 = st.columns(2)
        canales_sel = f1.multiselect(
            "Filtrar por canal de venta:",
            options=sorted(df_live["canal_venta"].unique()),
            default=sorted(df_live["canal_venta"].unique()),
        )
        estados_sel = f2.multiselect(
            "Filtrar por estado real:",
            options=sorted(df_live["estado"].unique()),
            default=sorted(df_live["estado"].unique()),
        )

        df_filt = df_live[
            (df_live["canal_venta"].isin(canales_sel))
            & (df_live["estado"].isin(estados_sel))
            & (df_live["riesgo_no_entrega"] >= umbral_riesgo)
        ].sort_values("riesgo_no_entrega", ascending=False)

        monto_riesgo = float(df_filt["total_orden"].sum())
        m1, m2 = st.columns(2)
        m1.metric("Órdenes por encima del umbral", f"{len(df_filt):,}")
        m2.metric("Monto total expuesto", f"${monto_riesgo:,.2f}")

        cols_vista = [
            "id_orden_ref",
            "canal_venta",
            "metodo_pago",
            "total_orden",
            "tiempo_entrega_dias",
            "cantidad_items",
            "estado",
            "estado_predicho",
            "riesgo_no_entrega",
            "accion_dss",
        ]
        df_mostrar = df_filt[cols_vista].copy()
        df_mostrar["riesgo_no_entrega"] = (df_mostrar["riesgo_no_entrega"] * 100).round(2)
        df_mostrar = df_mostrar.rename(columns={"riesgo_no_entrega": "riesgo_no_entrega (%)"})

        st.dataframe(df_mostrar.head(100), hide_index=True)

        csv_bytes = df_mostrar.to_csv(index=False).encode("utf-8")
        st.download_button(
            "⬇️ Descargar órdenes priorizadas (CSV)",
            data=csv_bytes,
            file_name="ordenes_riesgo_dss.csv",
            mime="text/csv",
        )

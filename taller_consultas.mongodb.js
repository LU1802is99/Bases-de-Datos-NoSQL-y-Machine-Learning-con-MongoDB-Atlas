// ============================================================================
// TALLER PRÁCTICO DE BASES DE DATOS NoSQL (MongoDB Atlas)
// Especialización en Ciencia de Datos
// ============================================================================
// Base de datos: ecommerce_taller
// Colecciones:
//   1. clientes:  _id, nombre, email, ciudad, segmento, fecha_registro, direccion {pais, depto}
//   2. ordenes:   _id, id_cliente, fecha_orden, canal_venta, metodo_pago, estado,
//                 tiempo_entrega_dias, items [{id_producto, cantidad, precio_unit}], total_orden, resena
//   3. productos: _id, sku, nombre, categoria, marca, precio_base ("$47.38"), stock,
//                 atributos {color, talla, peso_kg}
//
// URI de conexión (configurar en MongoDB for VS Code):
// mongodb+srv://estudiante_taller:claseIA@cluster0.wrt7oj0.mongodb.net/
// ============================================================================

use('ecommerce_taller');


// ============================================================================
// NIVEL 1: BAJO (Consultas Básicas, Filtros Simples y Proyecciones)
// ============================================================================

// Consulta 1: Inspección inicial de documentos
// Recupera un único documento de cada colección (clientes, ordenes y productos)
// para verificar la estructura real de sus campos y tipos de datos.
({
  cliente: db.clientes.findOne(),
  orden: db.ordenes.findOne(),
  producto: db.productos.findOne()
});


// Consulta 2: Filtrado exacto por categoría
// Lista el sku, nombre, marca y stock (excluyendo el _id) de todos los productos
// que pertenecen a la categoría 'Hogar'.
db.productos.find(
  { categoria: 'Hogar' },
  { _id: 0, sku: 1, nombre: 1, marca: 1, stock: 1 }
);


// Consulta 3: Operadores relacionales en inventario
// Encuentra todos los productos cuyo stock sea menor o igual a 15 unidades,
// ordenados de menor a mayor stock.
db.productos.find(
  { stock: { $lte: 15 } }
).sort({ stock: 1 });


// Consulta 4: Filtro múltiple con $in
// Obtén todas las órdenes cuyo estado sea 'Cancelada' o 'Devuelta',
// mostrando únicamente _id, id_cliente, estado y total_orden.
db.ordenes.find(
  { estado: { $in: ['Cancelada', 'Devuelta'] } },
  { id_cliente: 1, estado: 1, total_orden: 1 }
);


// Consulta 5: Detección de valores nulos
// Cuenta cuántos clientes tienen el campo ciudad igual a null o inexistente,
// y muestra los primeros 5 registros encontrados.
({
  total_sin_ciudad: db.clientes.countDocuments({
    $or: [{ ciudad: null }, { ciudad: { $exists: false } }]
  }),
  primeros_5_registros: db.clientes.find({
    $or: [{ ciudad: null }, { ciudad: { $exists: false } }]
  }).limit(5).toArray()
});


// Consulta 6: Consultas sobre documentos embebidos (Dot Notation)
// Lista el nombre, email y segmento de todos los clientes cuya dirección
// (direccion.pais) corresponda a 'Colombia' o 'Cuba'.
db.clientes.find(
  { 'direccion.pais': { $in: ['Colombia', 'Cuba'] } },
  { _id: 0, nombre: 1, email: 1, segmento: 1 }
);


// Consulta 7: Búsqueda por atributos anidados
// Encuentra todos los productos de color 'Negro' (atributos.color) y talla 'XL'
// (atributos.talla), ordenados descendentemente por atributos.peso_kg.
db.productos.find(
  { 'atributos.color': 'Negro', 'atributos.talla': 'XL' }
).sort({ 'atributos.peso_kg': -1 });


// Consulta 8: Rangos numéricos y canal de venta
// Recupera las órdenes realizadas por el canal_venta 'Web' cuyo total_orden
// esté estrictamente entre 500 y 1500 dólares.
db.ordenes.find({
  canal_venta: 'Web',
  total_orden: { $gt: 500, $lt: 1500 }
});


// Consulta 9: Expresiones regulares ($regex)
// Busca todos los clientes cuyo correo electrónico (email) pertenezca al
// dominio '@example.net' (sin distinguir mayúsculas o minúsculas).
db.clientes.find({
  email: { $regex: '@example\\.net$', $options: 'i' }
});


// Consulta 10: Paginación y Top-N básico
// Obtén las 10 órdenes con mayor tiempo_entrega_dias, mostrando _id,
// canal_venta, estado y tiempo_entrega_dias.
db.ordenes.find(
  {},
  { canal_venta: 1, estado: 1, tiempo_entrega_dias: 1 }
).sort({ tiempo_entrega_dias: -1 }).limit(10);


// ============================================================================
// NIVEL 2: MEDIO (Consultas en Arreglos, Fechas y Pipelines de Agregación Básicos)
// ============================================================================

// Consulta 11: Filtrado de fechas con ISODate
// Encuentra todas las órdenes realizadas durante el primer trimestre del año 2026
// (entre 2026-01-01 y 2026-03-31), mostrando el total de órdenes encontradas.
({
  total_ordenes: db.ordenes.countDocuments({
    fecha_orden: {
      $gte: ISODate('2026-01-01T00:00:00Z'),
      $lt: ISODate('2026-04-01T00:00:00Z')
    }
  }),
  ordenes: db.ordenes.find({
    fecha_orden: {
      $gte: ISODate('2026-01-01T00:00:00Z'),
      $lt: ISODate('2026-04-01T00:00:00Z')
    }
  }).toArray()
});


// Consulta 12: Consultas sobre arreglos con $size
// Identifica las órdenes que contienen exactamente 3 productos distintos en su
// arreglo items y cuyo método de pago sea 'Tarjeta'.
db.ordenes.find({
  items: { $size: 3 },
  metodo_pago: 'Tarjeta'
});


// Consulta 13: Uso de $elemMatch en ítems de orden
// Busca las órdenes donde al menos un ítem dentro de items tenga una cantidad
// mayor o igual a 5 unidades y un precio_unit superior a 100.
db.ordenes.find({
  items: {
    $elemMatch: {
      cantidad: { $gte: 5 },
      precio_unit: { $gt: 100 }
    }
  }
});


// Consulta 14: Agregación básica — Ventas por canal y estado
// Utiliza aggregate() para calcular el número total de órdenes, el ingreso total
// ($sum de total_orden) y el ticket promedio ($avg) agrupados por canal_venta y estado.
db.ordenes.aggregate([
  {
    $group: {
      _id: { canal_venta: '$canal_venta', estado: '$estado' },
      total_ordenes: { $sum: 1 },
      ingreso_total: { $sum: '$total_orden' },
      ticket_promedio: { $avg: '$total_orden' }
    }
  },
  {
    $project: {
      _id: 0,
      canal_venta: '$_id.canal_venta',
      estado: '$_id.estado',
      total_ordenes: 1,
      ingreso_total: { $round: ['$ingreso_total', 2] },
      ticket_promedio: { $round: ['$ticket_promedio', 2] }
    }
  },
  { $sort: { ingreso_total: -1 } }
]);


// Consulta 15: Distribución geográfica de clientes
// Agrupa la colección clientes por direccion.pais y segmento para obtener el
// conteo de clientes en cada combinación, ordenado de mayor a menor cantidad.
db.clientes.aggregate([
  {
    $group: {
      _id: { pais: '$direccion.pais', segmento: '$segmento' },
      cantidad_clientes: { $sum: 1 }
    }
  },
  {
    $project: {
      _id: 0,
      pais: '$_id.pais',
      segmento: '$_id.segmento',
      cantidad_clientes: 1
    }
  },
  { $sort: { cantidad_clientes: -1 } }
]);


// Consulta 16: Descomposición de arreglos con $unwind
// Descompone el arreglo items de las órdenes (excluyendo las 'Cancelada') para
// calcular las 10 referencias (id_producto) más vendidas según la suma total de cantidad.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  { $unwind: '$items' },
  {
    $group: {
      _id: '$items.id_producto',
      total_unidades_vendidas: { $sum: '$items.cantidad' }
    }
  },
  { $sort: { total_unidades_vendidas: -1 } },
  { $limit: 10 },
  {
    $project: {
      _id: 0,
      id_producto: '$_id',
      total_unidades_vendidas: 1
    }
  }
]);


// Consulta 17: Tiempos de entrega por método de pago
// Calcula el tiempo de entrega mínimo, promedio y máximo (tiempo_entrega_dias)
// por cada metodo_pago, considerando únicamente órdenes entregadas (no canceladas).
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  {
    $group: {
      _id: '$metodo_pago',
      tiempo_min_dias: { $min: '$tiempo_entrega_dias' },
      tiempo_promedio_dias: { $avg: '$tiempo_entrega_dias' },
      tiempo_max_dias: { $max: '$tiempo_entrega_dias' },
      total_ordenes: { $sum: 1 }
    }
  },
  {
    $project: {
      _id: 0,
      metodo_pago: '$_id',
      tiempo_min_dias: 1,
      tiempo_promedio_dias: { $round: ['$tiempo_promedio_dias', 2] },
      tiempo_max_dias: 1,
      total_ordenes: 1
    }
  },
  { $sort: { tiempo_promedio_dias: 1 } }
]);


// Consulta 18: Auditoría de calidad de datos en reseñas
// Calcula qué porcentaje de las órdenes totales tienen el campo resena en null
// frente a las que sí tienen una reseña registrada (usa $cond dentro de $group).
db.ordenes.aggregate([
  {
    $group: {
      _id: null,
      total_ordenes: { $sum: 1 },
      ordenes_sin_resena: {
        $sum: { $cond: [{ $eq: [{ $ifNull: ['$resena', null] }, null] }, 1, 0] }
      },
      ordenes_con_resena: {
        $sum: { $cond: [{ $ne: [{ $ifNull: ['$resena', null] }, null] }, 1, 0] }
      }
    }
  },
  {
    $project: {
      _id: 0,
      total_ordenes: 1,
      ordenes_sin_resena: 1,
      ordenes_con_resena: 1,
      pct_sin_resena: {
        $round: [{ $multiply: [{ $divide: ['$ordenes_sin_resena', '$total_ordenes'] }, 100] }, 2]
      },
      pct_con_resena: {
        $round: [{ $multiply: [{ $divide: ['$ordenes_con_resena', '$total_ordenes'] }, 100] }, 2]
      }
    }
  }
]);


// Consulta 19: Antigüedad de clientes por año de registro
// Extrae el año de fecha_registro ($year) en la colección clientes y cuenta
// cuántos clientes se registraron por año, ordenando cronológicamente.
db.clientes.aggregate([
  {
    $group: {
      _id: { $year: '$fecha_registro' },
      total_clientes: { $sum: 1 }
    }
  },
  {
    $project: {
      _id: 0,
      anio_registro: '$_id',
      total_clientes: 1
    }
  },
  { $sort: { anio_registro: 1 } }
]);


// Consulta 20: Valorización de inventario por categoría
// Calcula el stock total disponible y el número de SKUs distintos por categoria
// en productos, filtrando solo categorías con más de 500 unidades en stock.
db.productos.aggregate([
  {
    $group: {
      _id: '$categoria',
      stock_total: { $sum: '$stock' },
      skus_unicos: { $addToSet: '$sku' }
    }
  },
  {
    $project: {
      _id: 0,
      categoria: '$_id',
      stock_total: 1,
      skus_distintos: { $size: '$skus_unicos' }
    }
  },
  { $match: { stock_total: { $gt: 500 } } },
  { $sort: { stock_total: -1 } }
]);


// ============================================================================
// NIVEL 3: ALTO (Cruces con $lookup, Limpieza de Tipos y Análisis Multidimensional)
// ============================================================================

// Consulta 21: Limpieza de precio_base y cálculo de valor real de inventario
// En productos, precio_base está como texto con símbolo $ (ej. "$47.38").
// Limpia el símbolo $, conviértelo a número ($toDouble) y calcula el valor
// monetario total del inventario (precio_numerico * stock) por categoria.
db.productos.aggregate([
  {
    // $convert + onError evita fallos por valores sucios (null o "gratis") en precio_base
    $addFields: {
      precio_numerico: {
        $convert: {
          input: {
            $replaceAll: {
              input: { $toString: { $ifNull: ['$precio_base', ''] } },
              find: { $literal: '$' },
              replacement: ''
            }
          },
          to: 'double',
          onError: null,
          onNull: null
        }
      }
    }
  },
  {
    $group: {
      _id: '$categoria',
      valor_total_inventario: {
        $sum: { $multiply: [{ $ifNull: ['$precio_numerico', 0] }, '$stock'] }
      },
      stock_total: { $sum: '$stock' },
      skus_validos: { $sum: { $cond: [{ $ne: ['$precio_numerico', null] }, 1, 0] } },
      skus_precio_invalido: { $sum: { $cond: [{ $eq: ['$precio_numerico', null] }, 1, 0] } }
    }
  },
  {
    $project: {
      _id: 0,
      categoria: '$_id',
      valor_total_inventario: { $round: ['$valor_total_inventario', 2] },
      stock_total: 1,
      skus_validos: 1,
      skus_precio_invalido: 1
    }
  },
  { $sort: { valor_total_inventario: -1 } }
]);


// Consulta 22: Cruce $lookup entre Órdenes y Clientes
// Une ordenes con clientes (id_cliente -> _id) para calcular el gasto total
// acumulado y la cantidad de órdenes por segmento de cliente, excluyendo 'Cancelada'.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  {
    $lookup: {
      from: 'clientes',
      localField: 'id_cliente',
      foreignField: '_id',
      as: 'cliente'
    }
  },
  { $unwind: '$cliente' },
  {
    $group: {
      _id: '$cliente.segmento',
      cantidad_ordenes: { $sum: 1 },
      gasto_total_acumulado: { $sum: '$total_orden' }
    }
  },
  {
    $project: {
      _id: 0,
      segmento: '$_id',
      cantidad_ordenes: 1,
      gasto_total_acumulado: { $round: ['$gasto_total_acumulado', 2] }
    }
  },
  { $sort: { gasto_total_acumulado: -1 } }
]);


// Consulta 23: Ingresos reales por Categoría de Producto
// Realiza un $unwind de ordenes.items, haz un $lookup hacia productos
// (items.id_producto -> _id) y calcula los ingresos brutos (cantidad * precio_unit)
// y unidades vendidas por categoria y marca.
db.ordenes.aggregate([
  { $unwind: '$items' },
  {
    // Algunos ítems almacenan precio_unit como texto con "$"; se normaliza a double
    $addFields: {
      precio_unit_num: {
        $convert: {
          input: {
            $replaceAll: {
              input: { $toString: { $ifNull: ['$items.precio_unit', ''] } },
              find: { $literal: '$' },
              replacement: ''
            }
          },
          to: 'double',
          onError: null,
          onNull: null
        }
      }
    }
  },
  {
    $lookup: {
      from: 'productos',
      localField: 'items.id_producto',
      foreignField: '_id',
      as: 'producto'
    }
  },
  { $unwind: '$producto' },
  {
    $group: {
      _id: { categoria: '$producto.categoria', marca: '$producto.marca' },
      ingresos_brutos: {
        $sum: { $multiply: ['$items.cantidad', { $ifNull: ['$precio_unit_num', 0] }] }
      },
      unidades_vendidas: { $sum: '$items.cantidad' }
    }
  },
  {
    $project: {
      _id: 0,
      categoria: '$_id.categoria',
      marca: '$_id.marca',
      ingresos_brutos: { $round: ['$ingresos_brutos', 2] },
      unidades_vendidas: 1
    }
  },
  { $sort: { ingresos_brutos: -1 } }
]);


// Consulta 24: Top 10 Clientes VIP (Pareto de ingresos)
// Identifica los 10 clientes con mayor facturación histórica (órdenes válidas),
// mostrando _id, nombre, email, direccion.pais, número de órdenes, ticket promedio y gasto total.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  {
    $group: {
      _id: '$id_cliente',
      numero_ordenes: { $sum: 1 },
      ticket_promedio: { $avg: '$total_orden' },
      gasto_total: { $sum: '$total_orden' }
    }
  },
  { $sort: { gasto_total: -1 } },
  { $limit: 10 },
  {
    $lookup: {
      from: 'clientes',
      localField: '_id',
      foreignField: '_id',
      as: 'cliente'
    }
  },
  { $unwind: '$cliente' },
  {
    $project: {
      _id: 1,
      nombre: '$cliente.nombre',
      email: '$cliente.email',
      pais: '$cliente.direccion.pais',
      numero_ordenes: 1,
      ticket_promedio: { $round: ['$ticket_promedio', 2] },
      gasto_total: { $round: ['$gasto_total', 2] }
    }
  }
]);


// Consulta 25: Detección de discrepancias de precios (precio_unit vs precio_base)
// Cruza ordenes (desempaquetando items) con productos, convierte precio_base a número
// y detecta los ítems vendidos donde precio_unit difiere en más de un 20% respecto al precio_base.
db.ordenes.aggregate([
  { $unwind: '$items' },
  {
    $lookup: {
      from: 'productos',
      localField: 'items.id_producto',
      foreignField: '_id',
      as: 'producto'
    }
  },
  { $unwind: '$producto' },
  {
    $addFields: {
      precio_unit_num: {
        $convert: {
          input: {
            $replaceAll: {
              input: { $toString: { $ifNull: ['$items.precio_unit', ''] } },
              find: { $literal: '$' },
              replacement: ''
            }
          },
          to: 'double',
          onError: null,
          onNull: null
        }
      },
      precio_base_num: {
        $convert: {
          input: {
            $replaceAll: {
              input: { $toString: { $ifNull: ['$producto.precio_base', ''] } },
              find: { $literal: '$' },
              replacement: ''
            }
          },
          to: 'double',
          onError: null,
          onNull: null
        }
      }
    }
  },
  {
    $match: {
      precio_unit_num: { $ne: null },
      precio_base_num: { $gt: 0 }
    }
  },
  {
    $addFields: {
      diferencia_relativa: {
        $divide: [
          { $abs: { $subtract: ['$precio_unit_num', '$precio_base_num'] } },
          '$precio_base_num'
        ]
      }
    }
  },
  { $match: { diferencia_relativa: { $gt: 0.20 } } },
  {
    $project: {
      _id: 0,
      id_orden: '$_id',
      id_producto: '$items.id_producto',
      sku: '$producto.sku',
      nombre_producto: '$producto.nombre',
      precio_base: '$precio_base_num',
      precio_unit: '$precio_unit_num',
      diferencia_pct: { $round: [{ $multiply: ['$diferencia_relativa', 100] }, 2] }
    }
  },
  { $sort: { diferencia_pct: -1 } }
]);


// Consulta 26: Análisis de productos sin rotación (Left Anti-Join)
// Utiliza $lookup desde productos hacia ordenes para identificar todos los productos
// (_id, sku, nombre, categoria, stock) que nunca han sido incluidos en ninguna orden.
db.productos.aggregate([
  {
    $lookup: {
      from: 'ordenes',
      localField: '_id',
      foreignField: 'items.id_producto',
      as: 'ordenes_asociadas'
    }
  },
  { $match: { ordenes_asociadas: { $size: 0 } } },
  {
    $project: {
      _id: 1,
      sku: 1,
      nombre: 1,
      categoria: 1,
      stock: 1
    }
  }
]);


// Consulta 27: Tasa de cancelación por país y canal de venta
// Une ordenes con clientes y calcula, para cada direccion.pais y canal_venta,
// el total de órdenes, el total de órdenes 'Cancelada' y el porcentaje de cancelación.
db.ordenes.aggregate([
  {
    $lookup: {
      from: 'clientes',
      localField: 'id_cliente',
      foreignField: '_id',
      as: 'cliente'
    }
  },
  { $unwind: '$cliente' },
  {
    $group: {
      _id: { pais: '$cliente.direccion.pais', canal_venta: '$canal_venta' },
      total_ordenes: { $sum: 1 },
      ordenes_canceladas: {
        $sum: { $cond: [{ $eq: ['$estado', 'Cancelada'] }, 1, 0] }
      }
    }
  },
  {
    $project: {
      _id: 0,
      pais: '$_id.pais',
      canal_venta: '$_id.canal_venta',
      total_ordenes: 1,
      ordenes_canceladas: 1,
      porcentaje_cancelacion: {
        $round: [{ $multiply: [{ $divide: ['$ordenes_canceladas', '$total_ordenes'] }, 100] }, 2]
      }
    }
  },
  { $sort: { porcentaje_cancelacion: -1, total_ordenes: -1 } }
]);


// Consulta 28: Análisis de estacionalidad mensual (Series de Tiempo)
// Agrupa las órdenes válidas por año y mes ($dateToString con formato "%Y-%m" sobre fecha_orden),
// calculando ingresos totales, número de órdenes y clientes únicos ($addToSet + $size) por mes.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  {
    $group: {
      _id: { $dateToString: { format: '%Y-%m', date: '$fecha_orden' } },
      ingresos_totales: { $sum: '$total_orden' },
      numero_ordenes: { $sum: 1 },
      clientes_set: { $addToSet: '$id_cliente' }
    }
  },
  {
    $project: {
      _id: 0,
      anio_mes: '$_id',
      ingresos_totales: { $round: ['$ingresos_totales', 2] },
      numero_ordenes: 1,
      clientes_unicos: { $size: '$clientes_set' }
    }
  },
  { $sort: { anio_mes: 1 } }
]);


// Consulta 29: Perfilamiento físico de envíos por categoría
// Calcula el peso total enviado (items.cantidad * productos.atributos.peso_kg)
// y el tiempo promedio de entrega por categoria de producto.
db.ordenes.aggregate([
  { $unwind: '$items' },
  {
    $lookup: {
      from: 'productos',
      localField: 'items.id_producto',
      foreignField: '_id',
      as: 'producto'
    }
  },
  { $unwind: '$producto' },
  {
    $group: {
      _id: '$producto.categoria',
      peso_total_enviado_kg: {
        $sum: { $multiply: ['$items.cantidad', '$producto.atributos.peso_kg'] }
      },
      tiempo_promedio_entrega_dias: { $avg: '$tiempo_entrega_dias' },
      lineas_enviadas: { $sum: 1 }
    }
  },
  {
    $project: {
      _id: 0,
      categoria: '$_id',
      peso_total_enviado_kg: { $round: ['$peso_total_enviado_kg', 2] },
      tiempo_promedio_entrega_dias: { $round: ['$tiempo_promedio_entrega_dias', 2] },
      lineas_enviadas: 1
    }
  },
  { $sort: { peso_total_enviado_kg: -1 } }
]);


// Consulta 30: Consultas multifacéticas con $facet
// En una sola ejecución sobre ordenes, utiliza $facet para obtener simultáneamente:
// (a) Top 5 métodos de pago por ingreso,
// (b) Distribución de órdenes por estado, y
// (c) Estadísticas generales (mínimo, promedio, máximo y $stdDevPop) de total_orden.
db.ordenes.aggregate([
  {
    $facet: {
      top_5_metodos_pago: [
        {
          $group: {
            _id: '$metodo_pago',
            ingreso_total: { $sum: '$total_orden' },
            cantidad_ordenes: { $sum: 1 }
          }
        },
        {
          $project: {
            _id: 0,
            metodo_pago: '$_id',
            ingreso_total: { $round: ['$ingreso_total', 2] },
            cantidad_ordenes: 1
          }
        },
        { $sort: { ingreso_total: -1 } },
        { $limit: 5 }
      ],
      distribucion_por_estado: [
        {
          $group: {
            _id: '$estado',
            cantidad_ordenes: { $sum: 1 }
          }
        },
        {
          $project: {
            _id: 0,
            estado: '$_id',
            cantidad_ordenes: 1
          }
        },
        { $sort: { cantidad_ordenes: -1 } }
      ],
      estadisticas_total_orden: [
        { $match: { total_orden: { $ne: null } } },
        {
          $group: {
            _id: null,
            minimo: { $min: '$total_orden' },
            promedio: { $avg: '$total_orden' },
            maximo: { $max: '$total_orden' },
            desv_estandar_pop: { $stdDevPop: '$total_orden' },
            ordenes_validas: { $sum: 1 }
          }
        },
        {
          $project: {
            _id: 0,
            minimo: { $round: ['$minimo', 2] },
            promedio: { $round: ['$promedio', 2] },
            maximo: { $round: ['$maximo', 2] },
            desv_estandar_pop: { $round: ['$desv_estandar_pop', 2] },
            ordenes_validas: 1
          }
        }
      ]
    }
  }
]);


// ============================================================================
// NIVEL 4: MUY ALTO (Analítica Avanzada, Funciones de Ventana, RFM y ML)
// ============================================================================

// Consulta 31: Funciones de ventana ($setWindowFields) — Ingresos acumulados y ranking
// Calcula los ingresos mensuales totales y utiliza $setWindowFields para obtener:
// (a) el acumulado histórico móvil (running total) de ingresos y
// (b) el promedio móvil de ventas de los últimos 3 meses.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  {
    $group: {
      _id: { $dateTrunc: { date: '$fecha_orden', unit: 'month' } },
      ingresos_mes: { $sum: '$total_orden' },
      total_ordenes: { $sum: 1 }
    }
  },
  {
    $setWindowFields: {
      sortBy: { _id: 1 },
      output: {
        acumulado_historico: {
          $sum: '$ingresos_mes',
          window: { documents: ['unbounded', 'current'] }
        },
        promedio_movil_3m: {
          $avg: '$ingresos_mes',
          window: { range: [-2, 0], unit: 'month' }
        }
      }
    }
  },
  {
    $setWindowFields: {
      sortBy: { ingresos_mes: -1 },
      output: {
        ranking_ingreso_mensual: { $rank: {} }
      }
    }
  },
  {
    $project: {
      _id: 0,
      mes: { $dateToString: { format: '%Y-%m', date: '$_id' } },
      total_ordenes: 1,
      ingresos_mes: { $round: ['$ingresos_mes', 2] },
      acumulado_historico: { $round: ['$acumulado_historico', 2] },
      promedio_movil_3m: { $round: ['$promedio_movil_3m', 2] },
      ranking_ingreso_mensual: 1
    }
  },
  { $sort: { mes: 1 } }
]);


// Consulta 32: Ranking de productos dentro de cada categoría ($denseRank)
// Calcula el ingreso total por producto y utiliza $setWindowFields particionando por categoria
// para asignar un ranking ($denseRank) y el porcentaje que representa sobre el total de su categoría.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  { $unwind: '$items' },
  {
    $addFields: {
      precio_unit_num: {
        $convert: {
          input: {
            $replaceAll: {
              input: { $toString: { $ifNull: ['$items.precio_unit', ''] } },
              find: { $literal: '$' },
              replacement: ''
            }
          },
          to: 'double',
          onError: null,
          onNull: null
        }
      }
    }
  },
  {
    $group: {
      _id: '$items.id_producto',
      ingreso_total: {
        $sum: { $multiply: ['$items.cantidad', { $ifNull: ['$precio_unit_num', 0] }] }
      },
      unidades_vendidas: { $sum: '$items.cantidad' }
    }
  },
  {
    $lookup: {
      from: 'productos',
      localField: '_id',
      foreignField: '_id',
      as: 'producto'
    }
  },
  { $unwind: '$producto' },
  {
    $project: {
      _id: 0,
      id_producto: '$_id',
      sku: '$producto.sku',
      nombre: '$producto.nombre',
      categoria: '$producto.categoria',
      unidades_vendidas: 1,
      ingreso_total: 1
    }
  },
  {
    $setWindowFields: {
      partitionBy: '$categoria',
      sortBy: { ingreso_total: -1 },
      output: {
        ranking_categoria: { $denseRank: {} },
        total_categoria: {
          $sum: '$ingreso_total',
          window: { documents: ['unbounded', 'unbounded'] }
        }
      }
    }
  },
  {
    $project: {
      id_producto: 1,
      sku: 1,
      nombre: 1,
      categoria: 1,
      unidades_vendidas: 1,
      ingreso_total: { $round: ['$ingreso_total', 2] },
      ranking_categoria: 1,
      pct_sobre_categoria: {
        $round: [{ $multiply: [{ $divide: ['$ingreso_total', '$total_categoria'] }, 100] }, 2]
      }
    }
  },
  { $sort: { categoria: 1, ranking_categoria: 1 } }
]);


// Consulta 33: Segmentación de Clientes RFM (Recency, Frequency, Monetary)
// Sobre órdenes válidas calcula para cada cliente: Recency (días desde última compra hasta fecha máxima
// usando $dateDiff), Frequency (órdenes) y Monetary (gasto total), y clasifica en Alto, Medio, Bajo ($bucket/$switch).
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  {
    $group: {
      _id: '$id_cliente',
      ultima_compra: { $max: '$fecha_orden' },
      frequency: { $sum: 1 },
      monetary: { $sum: '$total_orden' }
    }
  },
  {
    $setWindowFields: {
      output: {
        fecha_maxima: {
          $max: '$ultima_compra',
          window: { documents: ['unbounded', 'unbounded'] }
        }
      }
    }
  },
  {
    $addFields: {
      recency_dias: {
        $dateDiff: { startDate: '$ultima_compra', endDate: '$fecha_maxima', unit: 'day' }
      }
    }
  },
  {
    $addFields: {
      segmento_rfm: {
        $switch: {
          branches: [
            {
              case: {
                $and: [
                  { $lte: ['$recency_dias', 90] },
                  { $gte: ['$frequency', 4] },
                  { $gte: ['$monetary', 15000] }
                ]
              },
              then: 'Alto'
            },
            {
              case: {
                $and: [
                  { $lte: ['$recency_dias', 180] },
                  { $gte: ['$frequency', 2] },
                  { $gte: ['$monetary', 5000] }
                ]
              },
              then: 'Medio'
            }
          ],
          default: 'Bajo'
        }
      }
    }
  },
  {
    $lookup: {
      from: 'clientes',
      localField: '_id',
      foreignField: '_id',
      as: 'cliente'
    }
  },
  { $unwind: '$cliente' },
  {
    $project: {
      _id: 0,
      id_cliente: '$_id',
      nombre: '$cliente.nombre',
      recency_dias: 1,
      frequency: 1,
      monetary: { $round: ['$monetary', 2] },
      segmento_rfm: 1
    }
  },
  { $sort: { monetary: -1 } }
]);


// Consulta 34: Análisis de Cohortes de Retención por Año de Registro
// Cruza clientes y ordenes para agrupar clientes por año de registro (cohorte) y calcular
// cuántos clientes de esa cohorte realizaron compras en cada año calendario posterior.
db.clientes.aggregate([
  { $addFields: { cohorte_anio: { $year: '$fecha_registro' } } },
  {
    $group: {
      _id: '$cohorte_anio',
      clientes_cohorte: { $sum: 1 },
      ids_clientes: { $push: '$_id' }
    }
  },
  {
    $lookup: {
      from: 'ordenes',
      let: { ids: '$ids_clientes' },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $in: ['$id_cliente', '$$ids'] },
                { $ne: ['$estado', 'Cancelada'] }
              ]
            }
          }
        },
        {
          $project: {
            id_cliente: 1,
            anio_compra: { $year: '$fecha_orden' }
          }
        }
      ],
      as: 'ordenes'
    }
  },
  { $unwind: '$ordenes' },
  { $match: { $expr: { $gte: ['$ordenes.anio_compra', '$_id'] } } },
  {
    $group: {
      _id: { cohorte_anio: '$_id', anio_compra: '$ordenes.anio_compra' },
      clientes_cohorte: { $first: '$clientes_cohorte' },
      clientes_activos_set: { $addToSet: '$ordenes.id_cliente' }
    }
  },
  {
    $project: {
      _id: 0,
      cohorte_anio: '$_id.cohorte_anio',
      anio_compra: '$_id.anio_compra',
      clientes_cohorte: 1,
      clientes_activos: { $size: '$clientes_activos_set' },
      tasa_retencion_pct: {
        $round: [
          {
            $multiply: [
              { $divide: [{ $size: '$clientes_activos_set' }, '$clientes_cohorte'] },
              100
            ]
          },
          2
        ]
      }
    }
  },
  { $sort: { cohorte_anio: 1, anio_compra: 1 } }
]);


// Consulta 35: Market Basket Analysis (Pares de productos comprados juntos)
// En órdenes con 2 o más ítems distintos, genera combinaciones de pares de id_producto
// comprados en la misma orden ($reduce o doble $unwind con prodA < prodB) para hallar los 10 pares más frecuentes.
db.ordenes.aggregate([
  // Se deduplican los id_producto dentro de la misma orden antes de armar pares
  {
    $project: {
      productos_unicos: { $setUnion: ['$items.id_producto', []] }
    }
  },
  { $match: { $expr: { $gte: [{ $size: '$productos_unicos' }, 2] } } },
  {
    $addFields: {
      prodA: '$productos_unicos',
      prodB: '$productos_unicos'
    }
  },
  { $unwind: '$prodA' },
  { $unwind: '$prodB' },
  { $match: { $expr: { $lt: ['$prodA', '$prodB'] } } },
  {
    $group: {
      _id: { prodA: '$prodA', prodB: '$prodB' },
      frecuencia_conjunta: { $sum: 1 }
    }
  },
  { $sort: { frecuencia_conjunta: -1 } },
  { $limit: 10 },
  {
    $lookup: {
      from: 'productos',
      localField: '_id.prodA',
      foreignField: '_id',
      as: 'infoA'
    }
  },
  {
    $lookup: {
      from: 'productos',
      localField: '_id.prodB',
      foreignField: '_id',
      as: 'infoB'
    }
  },
  {
    $project: {
      _id: 0,
      id_producto_A: '$_id.prodA',
      nombre_A: { $arrayElemAt: ['$infoA.nombre', 0] },
      id_producto_B: '$_id.prodB',
      nombre_B: { $arrayElemAt: ['$infoB.nombre', 0] },
      frecuencia_conjunta: 1
    }
  }
]);


// Consulta 36: Tiempo promedio entre compras sucesivas por cliente (Inter-purchase Time)
// Ordena las compras de cada cliente cronológicamente y usa $setWindowFields con $shift
// para obtener la fecha de la orden anterior, calculando el promedio de días entre compras.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  {
    $setWindowFields: {
      partitionBy: '$id_cliente',
      sortBy: { fecha_orden: 1 },
      output: {
        fecha_anterior: {
          $shift: { output: '$fecha_orden', by: -1 }
        }
      }
    }
  },
  { $match: { fecha_anterior: { $ne: null } } },
  {
    $addFields: {
      dias_entre_compras: {
        $dateDiff: { startDate: '$fecha_anterior', endDate: '$fecha_orden', unit: 'day' }
      }
    }
  },
  {
    $group: {
      _id: '$id_cliente',
      promedio_dias_entre_compras: { $avg: '$dias_entre_compras' },
      intervalos_medidos: { $sum: 1 }
    }
  },
  {
    $lookup: {
      from: 'clientes',
      localField: '_id',
      foreignField: '_id',
      as: 'cliente'
    }
  },
  { $unwind: '$cliente' },
  {
    $project: {
      _id: 0,
      id_cliente: '$_id',
      nombre: '$cliente.nombre',
      intervalos_medidos: 1,
      promedio_dias_entre_compras: { $round: ['$promedio_dias_entre_compras', 2] }
    }
  },
  { $sort: { promedio_dias_entre_compras: 1 } }
]);


// Consulta 37: Detección de anomalías en órdenes (Z-Score por segmento)
// Calcula la media y desviación estándar de total_orden por segmento de cliente y etiqueta
// como 'Anomalía' aquellas órdenes cuyo total_orden supere en más de 2.5 desviaciones estándar la media.
db.ordenes.aggregate([
  { $match: { total_orden: { $ne: null } } },
  {
    $lookup: {
      from: 'clientes',
      localField: 'id_cliente',
      foreignField: '_id',
      as: 'cliente'
    }
  },
  { $unwind: '$cliente' },
  {
    $setWindowFields: {
      partitionBy: '$cliente.segmento',
      output: {
        media_segmento: { $avg: '$total_orden' },
        std_segmento: { $stdDevPop: '$total_orden' }
      }
    }
  },
  {
    $addFields: {
      z_score: {
        $cond: [
          { $gt: ['$std_segmento', 0] },
          { $divide: [{ $subtract: ['$total_orden', '$media_segmento'] }, '$std_segmento'] },
          0
        ]
      }
    }
  },
  {
    $addFields: {
      etiqueta: { $cond: [{ $gt: ['$z_score', 2.5] }, 'Anomalía', 'Normal'] }
    }
  },
  // Descomenta la siguiente línea si deseas listar únicamente las anomalías:
  // { $match: { etiqueta: 'Anomalía' } },
  {
    $project: {
      _id: 1,
      id_cliente: 1,
      segmento: '$cliente.segmento',
      total_orden: 1,
      media_segmento: { $round: ['$media_segmento', 2] },
      std_segmento: { $round: ['$std_segmento', 2] },
      z_score: { $round: ['$z_score', 2] },
      etiqueta: 1
    }
  },
  { $sort: { z_score: -1 } }
]);


// Consulta 38: Auditoría de integridad referencial y consistencia financiera
// Verifica en un solo pipeline si existen: (a) órdenes cuyo total_orden no coincida con la suma
// de cantidad * precio_unit de sus items (tolerancia > 0.01), y (b) órdenes cuyo id_cliente no exista en clientes.
db.ordenes.aggregate([
  {
    $facet: {
      inconsistencias_financieras: [
        {
          $addFields: {
            total_calculado: {
              $sum: {
                $map: {
                  input: '$items',
                  as: 'item',
                  in: {
                    $multiply: [
                      '$$item.cantidad',
                      {
                        $ifNull: [
                          {
                            $convert: {
                              input: {
                                $replaceAll: {
                                  input: { $toString: { $ifNull: ['$$item.precio_unit', ''] } },
                                  find: { $literal: '$' },
                                  replacement: ''
                                }
                              },
                              to: 'double',
                              onError: null,
                              onNull: null
                            }
                          },
                          0
                        ]
                      }
                    ]
                  }
                }
              }
            }
          }
        },
        {
          $addFields: {
            diferencia: {
              $cond: [
                { $eq: ['$total_orden', null] },
                null,
                { $abs: { $subtract: ['$total_orden', '$total_calculado'] } }
              ]
            }
          }
        },
        {
          $match: {
            $or: [{ total_orden: null }, { diferencia: { $gt: 0.01 } }]
          }
        },
        {
          $project: {
            _id: 1,
            id_cliente: 1,
            total_orden: 1,
            total_calculado: { $round: ['$total_calculado', 2] },
            diferencia: { $round: ['$diferencia', 2] }
          }
        }
      ],
      ordenes_huerfanas_sin_cliente: [
        {
          $lookup: {
            from: 'clientes',
            localField: 'id_cliente',
            foreignField: '_id',
            as: 'cliente'
          }
        },
        { $match: { cliente: { $size: 0 } } },
        {
          $project: {
            _id: 1,
            id_cliente: 1,
            fecha_orden: 1,
            total_orden: 1
          }
        }
      ]
    }
  }
]);


// Consulta 39: Análisis de elasticidad y descuento implícito
// Para cada producto, compara el precio_unit efectivo frente a su precio_base limpio,
// calculando el descuento promedio otorgado ((precio_base - precio_unit) / precio_base) y su correlación con unidades vendidas.
db.ordenes.aggregate([
  { $match: { estado: { $ne: 'Cancelada' } } },
  { $unwind: '$items' },
  {
    $lookup: {
      from: 'productos',
      localField: 'items.id_producto',
      foreignField: '_id',
      as: 'producto'
    }
  },
  { $unwind: '$producto' },
  {
    $addFields: {
      precio_unit_num: {
        $convert: {
          input: {
            $replaceAll: {
              input: { $toString: { $ifNull: ['$items.precio_unit', ''] } },
              find: { $literal: '$' },
              replacement: ''
            }
          },
          to: 'double',
          onError: null,
          onNull: null
        }
      },
      precio_base_num: {
        $convert: {
          input: {
            $replaceAll: {
              input: { $toString: { $ifNull: ['$producto.precio_base', ''] } },
              find: { $literal: '$' },
              replacement: ''
            }
          },
          to: 'double',
          onError: null,
          onNull: null
        }
      }
    }
  },
  {
    $match: {
      precio_unit_num: { $ne: null },
      precio_base_num: { $gt: 0 }
    }
  },
  {
    $addFields: {
      descuento_implicito: {
        $divide: [
          { $subtract: ['$precio_base_num', '$precio_unit_num'] },
          '$precio_base_num'
        ]
      }
    }
  },
  {
    $group: {
      _id: '$items.id_producto',
      sku: { $first: '$producto.sku' },
      nombre: { $first: '$producto.nombre' },
      categoria: { $first: '$producto.categoria' },
      precio_base: { $first: '$precio_base_num' },
      precio_unit_promedio: { $avg: '$precio_unit_num' },
      descuento_promedio: { $avg: '$descuento_implicito' },
      unidades_vendidas: { $sum: '$items.cantidad' }
    }
  },
  {
    $setWindowFields: {
      output: {
        media_desc: {
          $avg: '$descuento_promedio',
          window: { documents: ['unbounded', 'unbounded'] }
        },
        media_unid: {
          $avg: '$unidades_vendidas',
          window: { documents: ['unbounded', 'unbounded'] }
        }
      }
    }
  },
  {
    $addFields: {
      dx: { $subtract: ['$descuento_promedio', '$media_desc'] },
      dy: { $subtract: ['$unidades_vendidas', '$media_unid'] }
    }
  },
  {
    $setWindowFields: {
      output: {
        sum_dx_dy: {
          $sum: { $multiply: ['$dx', '$dy'] },
          window: { documents: ['unbounded', 'unbounded'] }
        },
        sum_dx2: {
          $sum: { $pow: ['$dx', 2] },
          window: { documents: ['unbounded', 'unbounded'] }
        },
        sum_dy2: {
          $sum: { $pow: ['$dy', 2] },
          window: { documents: ['unbounded', 'unbounded'] }
        }
      }
    }
  },
  {
    $project: {
      _id: 0,
      id_producto: '$_id',
      sku: 1,
      nombre: 1,
      categoria: 1,
      precio_base: { $round: ['$precio_base', 2] },
      precio_unit_promedio: { $round: ['$precio_unit_promedio', 2] },
      descuento_promedio_pct: { $round: [{ $multiply: ['$descuento_promedio', 100] }, 2] },
      unidades_vendidas: 1,
      correlacion_pearson_descuento_unidades: {
        $round: [
          {
            $cond: [
              { $gt: [{ $multiply: ['$sum_dx2', '$sum_dy2'] }, 0] },
              {
                $divide: [
                  '$sum_dx_dy',
                  { $sqrt: { $multiply: ['$sum_dx2', '$sum_dy2'] } }
                ]
              },
              0
            ]
          },
          4
        ]
      }
    }
  },
  { $sort: { descuento_promedio_pct: -1 } }
]);


// Consulta 40: Ingeniería de Características (ABT) para Modelo Predictivo
// Genera un dataset a nivel de cliente (_id) con variables demográficas (segmento, pais, antiguedad_dias),
// transaccionales (total_ordenes, tasa_cancelacion, gasto_total, ticket_promedio, tiempo_entrega_promedio),
// de diversidad (categorias_distintas_compradas, canal_preferido) y churn_flag (1 si >180 días sin comprar, 0 si no).
db.clientes.aggregate([
  {
    $lookup: {
      from: 'ordenes',
      localField: '_id',
      foreignField: 'id_cliente',
      as: 'ordenes'
    }
  },
  { $unwind: { path: '$ordenes', preserveNullAndEmptyArrays: true } },
  { $unwind: { path: '$ordenes.items', preserveNullAndEmptyArrays: true } },
  {
    $lookup: {
      from: 'productos',
      localField: 'ordenes.items.id_producto',
      foreignField: '_id',
      as: 'producto'
    }
  },
  { $unwind: { path: '$producto', preserveNullAndEmptyArrays: true } },
  {
    // Consolidar primero a nivel (cliente, orden) para no duplicar métricas de orden por cada ítem
    $group: {
      _id: { id_cliente: '$_id', id_orden: '$ordenes._id' },
      segmento: { $first: '$segmento' },
      pais: { $first: '$direccion.pais' },
      fecha_registro: { $first: '$fecha_registro' },
      estado: { $first: '$ordenes.estado' },
      total_orden: { $first: '$ordenes.total_orden' },
      tiempo_entrega_dias: { $first: '$ordenes.tiempo_entrega_dias' },
      canal_venta: { $first: '$ordenes.canal_venta' },
      fecha_orden: { $first: '$ordenes.fecha_orden' },
      categorias_orden: { $addToSet: '$producto.categoria' }
    }
  },
  {
    $group: {
      _id: '$_id.id_cliente',
      segmento: { $first: '$segmento' },
      pais: { $first: '$pais' },
      fecha_registro: { $first: '$fecha_registro' },
      ordenes_ids: { $addToSet: '$_id.id_orden' },
      ordenes_canceladas: {
        $sum: { $cond: [{ $eq: ['$estado', 'Cancelada'] }, 1, 0] }
      },
      gasto_total: {
        $sum: {
          $cond: [
            { $and: [{ $ne: ['$_id.id_orden', null] }, { $ne: ['$estado', 'Cancelada'] }] },
            { $ifNull: ['$total_orden', 0] },
            0
          ]
        }
      },
      tickets_validos: {
        $push: {
          $cond: [
            {
              $and: [
                { $ne: ['$_id.id_orden', null] },
                { $ne: ['$estado', 'Cancelada'] },
                { $ne: ['$total_orden', null] }
              ]
            },
            '$total_orden',
            '$$REMOVE'
          ]
        }
      },
      tiempos_entrega: {
        $push: {
          $cond: [{ $ne: ['$_id.id_orden', null] }, '$tiempo_entrega_dias', '$$REMOVE']
        }
      },
      canales: {
        $push: {
          $cond: [{ $ne: ['$_id.id_orden', null] }, '$canal_venta', '$$REMOVE']
        }
      },
      ultima_compra: { $max: '$fecha_orden' },
      categorias_por_orden: { $push: '$categorias_orden' }
    }
  },
  {
    $setWindowFields: {
      output: {
        fecha_referencia: {
          $max: '$ultima_compra',
          window: { documents: ['unbounded', 'unbounded'] }
        }
      }
    }
  },
  {
    $addFields: {
      total_ordenes: {
        $size: {
          $filter: { input: '$ordenes_ids', as: 'o', cond: { $ne: ['$$o', null] } }
        }
      },
      categorias_unicas: {
        $reduce: {
          input: '$categorias_por_orden',
          initialValue: [],
          in: { $setUnion: ['$$value', '$$this'] }
        }
      },
      canal_preferido: {
        $let: {
          vars: {
            conteos: {
              $map: {
                input: { $setUnion: ['$canales', []] },
                as: 'c',
                in: {
                  canal: '$$c',
                  cnt: {
                    $size: {
                      $filter: { input: '$canales', as: 'x', cond: { $eq: ['$$x', '$$c'] } }
                    }
                  }
                }
              }
            }
          },
          in: {
            $getField: {
              field: 'canal',
              input: {
                $reduce: {
                  input: '$$conteos',
                  initialValue: { canal: null, cnt: -1 },
                  in: { $cond: [{ $gt: ['$$this.cnt', '$$value.cnt'] }, '$$this', '$$value'] }
                }
              }
            }
          }
        }
      }
    }
  },
  {
    $project: {
      _id: 1,
      segmento: 1,
      pais: 1,
      antiguedad_dias: {
        $dateDiff: { startDate: '$fecha_registro', endDate: '$fecha_referencia', unit: 'day' }
      },
      total_ordenes: 1,
      tasa_cancelacion: {
        $round: [
          {
            $cond: [
              { $gt: ['$total_ordenes', 0] },
              { $divide: ['$ordenes_canceladas', '$total_ordenes'] },
              0
            ]
          },
          4
        ]
      },
      gasto_total: { $round: ['$gasto_total', 2] },
      ticket_promedio: {
        $round: [
          {
            $cond: [
              { $gt: [{ $size: '$tickets_validos' }, 0] },
              { $avg: '$tickets_validos' },
              0
            ]
          },
          2
        ]
      },
      tiempo_entrega_promedio: {
        $round: [
          {
            $cond: [
              { $gt: [{ $size: '$tiempos_entrega' }, 0] },
              { $avg: '$tiempos_entrega' },
              null
            ]
          },
          2
        ]
      },
      categorias_distintas_compradas: { $size: '$categorias_unicas' },
      canal_preferido: 1,
      churn_flag: {
        $cond: [
          {
            $or: [
              { $eq: ['$ultima_compra', null] },
              {
                $gt: [
                  { $dateDiff: { startDate: '$ultima_compra', endDate: '$fecha_referencia', unit: 'day' } },
                  180
                ]
              }
            ]
          },
          1,
          0
        ]
      }
    }
  },
  { $sort: { _id: 1 } }
]);

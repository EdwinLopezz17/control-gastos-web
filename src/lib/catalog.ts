export const UNCATEGORIZED = "Sin categoría";
export const REST_CATEGORY = "Resto";

export const EXPENSE_CATALOG: Record<string, string[]> = {
  Alimentación: ["Supermercado", "Restaurantes", "Delivery", "Cafetería"],
  Transporte: ["Combustible", "Taxi / Apps", "Transporte público", "Mantenimiento"],
  Vivienda: ["Alquiler", "Luz", "Agua", "Internet", "Gas"],
  Salud: ["Farmacia", "Consultas", "Seguro", "Gimnasio"],
  Entretenimiento: ["Streaming", "Cine", "Salidas", "Juegos"],
  Compras: ["Ropa", "Tecnología", "Hogar", "Cuidado personal"],
  Educación: ["Cursos", "Libros", "Colegiatura"],
  Servicios: ["Telefonía", "Suscripciones", "Comisiones bancarias"],
  Viajes: ["Pasajes", "Hospedaje", "Tours"],
  Otros: ["Regalos", "Mascotas", "Donaciones", "Varios"],
};

export const CATALOG_CATEGORIES = Object.keys(EXPENSE_CATALOG);

export const INCOME_SOURCES = ["Sueldo", "Freelance", "Bono", "Ventas", "Otro"];

export const CASH_LABEL = "Efectivo / débito";

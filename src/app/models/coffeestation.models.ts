export interface ApiPage<T> {
  content: T[];
  totalElements: number;
  totalPages?: number;
  number?: number;
  size?: number;
}

export interface ApiProduct {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio: number;
  disponible: boolean;
  activo: boolean;
  categoriaNombre: string;
  alergenos: string[];
}

export interface ApiCategory {
  id: number;
  nombre: string;
  disponibilidad: boolean;
  productosActivos: number;
}

export interface ApiAllergen {
  id: number;
  nombre: string;
}

export interface ApiOrderLine {
  productoId: number;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  alergenos?: string[];
}

export interface ApiOrder {
  id: number;
  numeroTurno: number;
  fecha: string;
  estado: string;
  clienteId: number | null;
  lineas: ApiOrderLine[];
  subtotal?: number;
  descuento?: number;
  total?: number;
  baseImponible?: number;
  iva?: number;
}

export interface ApiCouponValidation {
  codigo: string;
  valido: boolean;
  descuentoAplicado: number;
  totalConDescuento: number;
  mensaje: string;
}

export interface ApiDailySales {
  numPedidos: number;
  total: number;
  base: number;
  iva: number;
}

export interface ApiProductRanking {
  nombre: string;
  totalVendido: number;
}

export interface CreateCoupon {
  codigo: string;
  tipo: 'porcentaje' | 'fijo';
  valor: number;
  fechaInicio: string;
  fechaFin: string;
  maxUsos: number;
  importeMinimo: number;
  emailCliente?: string;
}

export interface CreateProduct {
  nombre: string;
  descripcion: string;
  precio: number;
  idCategoria: number;
  idAlergenos: number[];
}

export interface UpdateProduct extends Omit<CreateProduct, 'idAlergenos'> {
  idsAlergenos: number[];
}

export interface ApiCoupon {
  id: number;
  codigo: string;
  tipo: string;
  valor: number;
  activo: boolean;
}

export interface ApiTokenResponse {
  token: string;
  tipo: string;
  expiraEnSegundos: number;
  nombre: string;
  rol: string;
}

export interface ApiUser {
  id: number;
  nombre: string;
  email: string;
  rol: string;
}

export interface ProductSearch {
  categoriaId?: number;
  nombre?: string;
  precioMaximo?: number;
  disponible?: boolean;
  excluirAlergenoId?: number;
  page?: number;
  size?: number;
  sort?: string;
}

export class ProductoCarta {
  readonly id: number;
  readonly name: string;
  readonly category: string;
  readonly description: string;
  readonly price: number;
  readonly allergens: string[];
  readonly productAvailable: boolean;
  readonly available: boolean;

  protected constructor(product: ApiProduct, categoryAvailable: boolean) {
    this.id = product.id;
    this.name = product.nombre;
    this.category = product.categoriaNombre;
    this.description = product.descripcion ?? '';
    this.price = product.precio;
    this.allergens = product.alergenos ?? [];
    this.productAvailable = product.disponible;
    this.available = product.activo && product.disponible && categoryAvailable;
  }

  canAddToCart(): boolean {
    return false;
  }
}

export class ProductoDisponible extends ProductoCarta {
  constructor(product: ApiProduct, categoryAvailable: boolean) {
    super(product, categoryAvailable);
  }

  override canAddToCart(): boolean {
    return this.available;
  }
}

export class ProductoAgotado extends ProductoCarta {
  constructor(product: ApiProduct, categoryAvailable: boolean) {
    super(product, categoryAvailable);
  }
}

export function crearProductoCarta(
  product: ApiProduct,
  categoryAvailable: boolean,
): ProductoCarta {
  const disponible = product.activo && product.disponible && categoryAvailable;
  return disponible
    ? new ProductoDisponible(product, categoryAvailable)
    : new ProductoAgotado(product, categoryAvailable);
}

export class LineaCarrito {
  constructor(
    readonly producto: ProductoCarta,
    readonly cantidad: number,
  ) {}

  get subtotal(): number {
    return this.producto.price * this.cantidad;
  }
}

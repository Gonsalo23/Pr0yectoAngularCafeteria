import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface ApiPage<T> {
  content: T[];
  totalElements: number;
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

export interface ApiOrderLine {
  productoId: number;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface ApiOrder {
  id: number;
  numeroTurno: number;
  fecha: string;
  estado: string;
  clienteId: number | null;
  lineas: ApiOrderLine[];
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

export interface ApiCoupon {
  id: number;
  codigo: string;
  tipo: string;
  valor: number;
  activo: boolean;
}

@Injectable({ providedIn: 'root' })
export class CafeteriaApiService {
  private readonly http = inject(HttpClient);

  async listProducts(): Promise<ApiProduct[]> {
    const params = new HttpParams()
      .set('page', 0)
      .set('size', 100)
      .set('sort', 'nombre,asc');
    const page = await firstValueFrom(
      this.http.get<ApiPage<ApiProduct>>('/productos', { params }),
    );
    return page.content;
  }

  listCategories(): Promise<ApiCategory[]> {
    return firstValueFrom(
      this.http.get<ApiCategory[]>('/api/v1/categorias'),
    );
  }

  async listOrders(): Promise<ApiOrder[]> {
    const params = new HttpParams()
      .set('page', 0)
      .set('size', 100)
      .set('sort', 'fecha,desc');
    const page = await firstValueFrom(
      this.http.get<ApiPage<ApiOrder>>('/pedidos', { params }),
    );
    return page.content;
  }

  createOrder(
    lineas: { productoId: number; cantidad: number }[],
    codigoCupon?: string,
  ): Promise<ApiOrder> {
    return firstValueFrom(
      this.http.post<ApiOrder>('/pedidos', {
        lineas,
        ...(codigoCupon ? { codigoCupon } : {}),
      }),
    );
  }

  changeOrderState(id: number, estado: string): Promise<ApiOrder> {
    return firstValueFrom(
      this.http.patch<ApiOrder>(`/pedidos/${id}/estado`, { estado }),
    );
  }

  changeCategoryAvailability(id: number, disponibilidad: boolean): Promise<void> {
    return firstValueFrom(
      this.http.patch<void>(`/api/v1/categorias/${id}/disponibilidad`, {
        disponibilidad,
      }),
    );
  }

  createProduct(product: CreateProduct): Promise<ApiProduct> {
    return firstValueFrom(this.http.post<ApiProduct>('/productos', product));
  }

  validateCoupon(
    codigo: string,
    subtotal: number,
    emailCliente?: string,
  ): Promise<ApiCouponValidation> {
    return firstValueFrom(
      this.http.post<ApiCouponValidation>('/cupones/validar', {
        codigo,
        subtotal,
        ...(emailCliente ? { emailCliente } : {}),
      }),
    );
  }

  createCoupon(coupon: CreateCoupon): Promise<ApiCoupon> {
    return firstValueFrom(this.http.post<ApiCoupon>('/cupones', coupon));
  }

  dailySales(fecha: string): Promise<ApiDailySales> {
    const params = new HttpParams().set('fecha', fecha);
    return firstValueFrom(
      this.http.get<ApiDailySales>('/informes/ventas-dia', { params }),
    );
  }

  productRanking(desde: string, hasta: string): Promise<ApiProductRanking[]> {
    const params = new HttpParams()
      .set('desde', desde)
      .set('hasta', hasta)
      .set('limite', 5);
    return firstValueFrom(
      this.http.get<ApiProductRanking[]>('/informes/productos-ranking', {
        params,
      }),
    );
  }
}

import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import {
  ApiAllergen,
  ApiCategory,
  ApiCoupon,
  ApiCouponValidation,
  ApiDailySales,
  ApiOrder,
  ApiPage,
  ApiProduct,
  ApiProductRanking,
  ApiTokenResponse,
  ApiUser,
  CreateCoupon,
  CreateProduct,
  ProductSearch,
  UpdateProduct,
} from './models/coffeestation.models';

export type {
  ApiAllergen,
  ApiCategory,
  ApiCoupon,
  ApiCouponValidation,
  ApiDailySales,
  ApiOrder,
  ApiOrderLine,
  ApiPage,
  ApiProduct,
  ApiProductRanking,
  ApiTokenResponse,
  ApiUser,
  CreateCoupon,
  CreateProduct,
} from './models/coffeestation.models';

@Injectable({ providedIn: 'root' })
export class CafeteriaApiService {
  private readonly http = inject(HttpClient);

  login(email: string, password: string): Promise<ApiTokenResponse> {
    return firstValueFrom(
      this.http.post<ApiTokenResponse>('/auth/login', { email, password }),
    );
  }

  register(name: string, dni: string, email: string, password: string): Promise<ApiUser> {
    return firstValueFrom(
      this.http.post<ApiUser>('/auth/registro', {
        nombre: name,
        dni,
        email,
        password,
      }),
    );
  }

  searchProducts(filters: ProductSearch = {}): Observable<ApiPage<ApiProduct>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 100)
      .set('sort', filters.sort ?? 'nombre,asc');
    if (filters.categoriaId !== undefined) params = params.set('categoriaId', filters.categoriaId);
    if (filters.nombre?.trim()) params = params.set('nombre', filters.nombre.trim());
    if (filters.precioMaximo !== undefined) params = params.set('precioMaximo', filters.precioMaximo);
    if (filters.disponible !== undefined) params = params.set('disponible', filters.disponible);
    if (filters.excluirAlergenoId !== undefined) {
      params = params.set('excluirAlergenoId', filters.excluirAlergenoId);
    }
    return this.http.get<ApiPage<ApiProduct>>('/productos', { params });
  }

  async listProducts(filters: ProductSearch = {}): Promise<ApiProduct[]> {
    const page = await firstValueFrom(this.searchProducts(filters));
    return page.content;
  }

  getProduct(id: number): Promise<ApiProduct> {
    return firstValueFrom(this.http.get<ApiProduct>(`/productos/${id}`));
  }

  listCategories(): Promise<ApiCategory[]> {
    return firstValueFrom(this.http.get<ApiCategory[]>('/categorias'));
  }

  listAllergens(): Promise<ApiAllergen[]> {
    return firstValueFrom(this.http.get<ApiAllergen[]>('/api/v1/alergenos'));
  }

  listOrders$(): Observable<ApiPage<ApiOrder>> {
    const params = new HttpParams()
      .set('page', 0)
      .set('size', 100)
      .set('sort', 'fecha,desc');
    return this.http.get<ApiPage<ApiOrder>>('/pedidos', { params });
  }

  async listOrders(): Promise<ApiOrder[]> {
    const page = await firstValueFrom(this.listOrders$());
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

  getOrder(id: number): Promise<ApiOrder> {
    return firstValueFrom(this.http.get<ApiOrder>(`/pedidos/${id}`));
  }

  changeCategoryAvailability(id: number, disponibilidad: boolean): Promise<void> {
    return firstValueFrom(
      this.http.patch<void>(`/categorias/${id}/disponibilidad`, {
        disponibilidad,
      }),
    );
  }

  createProduct(product: CreateProduct): Promise<ApiProduct> {
    return firstValueFrom(this.http.post<ApiProduct>('/productos', product));
  }

  updateProduct(id: number, product: CreateProduct): Promise<ApiProduct> {
    const { idAlergenos, ...fields } = product;
    const update: UpdateProduct = {
      ...fields,
      idsAlergenos: idAlergenos,
    };
    return firstValueFrom(this.http.put<ApiProduct>(`/productos/${id}`, update));
  }

  changeProductAvailability(id: number, disponible: boolean): Promise<void> {
    return firstValueFrom(
      this.http.patch<void>(`/productos/${id}/disponibilidad`, { disponible }),
    );
  }

  deactivateProduct(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/productos/${id}`));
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

  getUser(id: number): Promise<ApiUser> {
    return firstValueFrom(this.http.get<ApiUser>(`/api/v1/usuarios/${id}`));
  }

  dailySales(fecha: string): Promise<ApiDailySales> {
    const params = new HttpParams().set('fecha', fecha);
    return firstValueFrom(
      this.http.get<ApiDailySales>('/informes/ventas-dia', { params }),
    );
  }

  productRanking(desde: string, hasta: string, limite = 5): Promise<ApiProductRanking[]> {
    const params = new HttpParams()
      .set('desde', desde)
      .set('hasta', hasta)
      .set('limite', limite);
    const request = (path: string) =>
      firstValueFrom(this.http.get<ApiProductRanking[]>(path, { params }));

    return request('/api/v1/informes/productos-top')
      .catch((versionedError: unknown) => {
        if (!(versionedError instanceof HttpErrorResponse) || ![404, 405].includes(versionedError.status)) {
          throw versionedError;
        }
        return request('/informes/productos-top').catch((currentError: unknown) => {
          if (!(currentError instanceof HttpErrorResponse) || ![404, 405].includes(currentError.status)) {
            throw currentError;
          }
          return request('/informes/productos-ranking');
        });
      });
  }
}

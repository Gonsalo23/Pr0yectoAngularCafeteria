import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CafeteriaApiService } from './cafeteria-api.service';

describe('CafeteriaApiService', () => {
  let api: CafeteriaApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CafeteriaApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the paginated products from the Spring API', async () => {
    const productsRequest = api.listProducts();
    const request = http.expectOne(
      (candidate) => candidate.url === '/productos' && candidate.params.get('size') === '100',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ content: [], totalElements: 0 });
    expect(await productsRequest).toEqual([]);
  });

  it('creates orders with the backend request shape', async () => {
    const orderRequest = api.createOrder([{ productoId: 7, cantidad: 2 }], 'CAFE10');
    const request = http.expectOne('/pedidos');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      lineas: [{ productoId: 7, cantidad: 2 }],
      codigoCupon: 'CAFE10',
    });
    request.flush({ id: 12, numeroTurno: 3, fecha: '', estado: 'pendiente', lineas: [] });
    expect(await orderRequest).toEqual({
      id: 12,
      numeroTurno: 3,
      fecha: '',
      estado: 'pendiente',
      lineas: [],
    });
  });

  it('sends valid backend states when updating an order', async () => {
    const updateRequest = api.changeOrderState(12, 'en_preparacion');
    const request = http.expectOne('/pedidos/12/estado');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ estado: 'en_preparacion' });
    request.flush({ id: 12, numeroTurno: 3, fecha: '', estado: 'en_preparacion', lineas: [] });
    expect((await updateRequest).estado).toBe('en_preparacion');
  });
});

import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { CafeteriaApiService } from './cafeteria-api.service';
import { AuthSessionService } from './auth-session.service';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { of } from 'rxjs';

describe('App', () => {
  const apiMock = {
    searchProducts: () => of({ content: [], totalElements: 0 }),
    listOrders$: () => of({ content: [], totalElements: 0 }),
    listProducts: () => Promise.resolve([]),
    listCategories: () => Promise.resolve([]),
    listOrders: () => Promise.resolve([]),
    dailySales: () => Promise.resolve({ numPedidos: 0, total: 0, base: 0, iva: 0 }),
    productRanking: () => Promise.resolve([]),
    login: () => Promise.resolve({
      token: 'jwt-test-token',
      tipo: 'Bearer',
      expiraEnSegundos: 3600,
      nombre: 'Cliente de prueba',
      rol: 'CLIENTE',
    }),
    register: () => Promise.resolve({
      id: 1,
      nombre: 'Cliente de prueba',
      email: 'cliente@example.com',
      rol: 'CLIENTE',
    }),
  };

  beforeEach(async () => {
    sessionStorage.removeItem('coffee-station-session');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), { provide: CafeteriaApiService, useValue: apiMock }],
    })
      .compileComponents();
  });

  afterEach(() => sessionStorage.removeItem('coffee-station-session'));

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders the public homepage', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.public-home h1')?.textContent).toContain('Cada mañana');
  });

  it('logs in with backend role and persists its bearer session', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.screen.set('auth');
    app.clientEmail.set('cliente@example.com');
    app.authPassword.set('password123');

    await app.enter();

    expect(app.role()).toBe('CLIENTE');
    expect(app.screen()).toBe('client');
    expect(TestBed.inject(AuthSessionService).token()).toBe('jwt-test-token');
  });

  it('registers new customer accounts through the backend service', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.clientName.set('Cliente de prueba');
    app.clientEmail.set('cliente@example.com');
    app.authPassword.set('password123');

    await app.register();

    expect(app.authMode()).toBe('login');
    expect(app.successMessage()).toContain('Cuenta creada');
  });
});

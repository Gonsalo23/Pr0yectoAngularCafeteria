import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { CafeteriaApiService } from './cafeteria-api.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.removeItem('coffee-station-session');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {
          provide: CafeteriaApiService,
          useValue: {
            listProducts: () => Promise.resolve([]),
            listCategories: () => Promise.resolve([]),
            listOrders: () => Promise.resolve([]),
            searchProducts: () => ({ subscribe: () => ({}) }),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => localStorage.removeItem('coffee-station-session'));

  it('creates the routed application shell', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });
});

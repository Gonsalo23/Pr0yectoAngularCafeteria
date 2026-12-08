import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { ReportsComponent } from './reports.component';

describe('ReportsComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReportsComponent],
      providers: [
        provideRouter([]),
        {
          provide: CafeteriaApiService,
          useValue: {
            dailySales: () => Promise.resolve({ total: 0, base: 0, iva: 0, numPedidos: 0 }),
            productRanking: () => Promise.resolve([]),
            createCoupon: () => Promise.resolve({}),
          },
        },
      ],
    }).compileComponents();
  });

  it('creates the reports and coupon page', () => {
    const fixture = TestBed.createComponent(ReportsComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('rejects percentage coupons above 100%', async () => {
    const component = TestBed.createComponent(ReportsComponent).componentInstance;
    component.coupon.update((coupon) => ({ ...coupon, code: 'SAVE', value: '101', maxUses: '5' }));

    await component.createCoupon();

    expect(component.error()).toContain('no puede superar el 100 %');
  });

  it('does not request a ranking with a reversed date range', async () => {
    const component = TestBed.createComponent(ReportsComponent).componentInstance;
    component.rankingStart.set('2026-12-07');
    component.rankingEnd.set('2026-12-06');

    await component.load();

    expect(component.error()).toContain('no puede ser posterior');
  });

  it('opens the coupon modal, suggests a code, and updates live preview', () => {
    const fixture = TestBed.createComponent(ReportsComponent);
    const component = fixture.componentInstance;

    component.openCoupon();
    component.suggestCouponCode();
    component.setCouponType('fijo');
    component.coupon.update((c) => ({ ...c, value: '4.5', maxUses: '25', minimum: '12' }));
    fixture.detectChanges();

    expect(component.showCoupon()).toBe(true);
    expect(component.coupon().code).toMatch(/^[A-Z]+\d{3}$/);
    expect(component.couponDiscountPreview).toBe('4,50 €');
    expect(component.couponMinimumPreview).toBe('Mín. 12,00 €');
    expect(component.couponUsesPreview).toBe('25 usos máx.');
    expect(fixture.nativeElement.querySelector('.coupon-ticket')).toBeTruthy();

    component.closeCoupon();
    expect(component.showCoupon()).toBe(false);
  });
});

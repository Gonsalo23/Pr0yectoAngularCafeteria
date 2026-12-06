import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { ReportsComponent } from './reports.component';

describe('ReportsComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReportsComponent],
      providers: [provideRouter([]), { provide: CafeteriaApiService, useValue: {} }],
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
});

import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AdminComponent } from './admin.component';

describe('AdminComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [provideRouter([]), { provide: CafeteriaApiService, useValue: {} }],
    }).compileComponents();
  });

  it('creates the administration dashboard', () => {
    const fixture = TestBed.createComponent(AdminComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});

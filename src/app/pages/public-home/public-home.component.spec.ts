import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { PublicHomeComponent } from './public-home.component';

describe('PublicHomeComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PublicHomeComponent],
      providers: [provideRouter([]), { provide: CafeteriaApiService, useValue: {} }],
    }).compileComponents();
  });

  it('creates the public landing page', () => {
    const fixture = TestBed.createComponent(PublicHomeComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});

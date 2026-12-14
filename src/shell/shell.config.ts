import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter, Routes, withComponentInputBinding } from '@angular/router';
import { AppComponent } from '../features/app/app';
import { editorRoutes } from './editor-routes';

const routes: Routes = [
  { path: '', component: AppComponent },
  ...editorRoutes,
  { path: '**', redirectTo: '' },
];

export const shellConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
  ],
};

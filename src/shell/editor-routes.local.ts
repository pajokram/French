import type { Routes } from '@angular/router';

const editorEnabled = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export const editorLink = editorEnabled
  ? {
      href: 'editor',
      title: 'Editor',
      action: 'Im Editor bearbeiten',
    }
  : null;
export const editorRoutes: Routes = editorEnabled
  ? [
      {
        path: 'editor',
        loadComponent: () =>
          import('../features/editor/components/editor.component').then((m) => m.EditorComponent),
      },
    ]
  : [];

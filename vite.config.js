import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
    base: '/zahira-boutique/',
  build: {
    rollupOptions: {
      input: {
        home: resolve(root, 'index.html'),
        admin: resolve(root, 'admin.html'),
        products: resolve(root, 'products.html'),
        newSale: resolve(root, 'new-sale.html'),
        payments: resolve(root, 'payments.html'),
        salesHistory: resolve(root, 'sales-history.html'),
        salesReports: resolve(root, 'sales-reports.html'),
cashReconciliation: resolve(root, 'cash-reconciliation.html'),
employees: resolve(root, 'employees.html'),
      },
    },
  },
});

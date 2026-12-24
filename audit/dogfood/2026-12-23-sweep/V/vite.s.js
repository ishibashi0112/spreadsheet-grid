import react from '@vitejs/plugin-react';
export default { base: './', plugins: [react()], resolve: { dedupe: ['react', 'react-dom'] }, build: { target: 'es2022', outDir: 'dist/s', emptyOutDir: true, rollupOptions: { input: 'ssrm.html' } } };

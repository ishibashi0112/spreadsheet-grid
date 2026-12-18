{
  "name": "react-wide",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@ishibashi0112/spreadsheet-grid": "file:__PACKS__/ishibashi0112-spreadsheet-grid-2.0.2.tgz",
    "@ishibashi0112/spreadsheet-grid-core": "file:__PACKS__/ishibashi0112-spreadsheet-grid-core-2.0.2.tgz",
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  },
  "overrides": {
    "@ishibashi0112/spreadsheet-grid-core": "file:__PACKS__/ishibashi0112-spreadsheet-grid-core-2.0.2.tgz"
  },
  "devDependencies": {
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.1",
    "typescript": "~5.9.3",
    "vite": "^8.4.4"
  }
}
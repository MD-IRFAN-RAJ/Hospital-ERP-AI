import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { DataCacheProvider } from './context/DataCacheContext.jsx'
import { NotificationProvider } from './context/NotificationContext.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <NotificationProvider>
      <AuthProvider>
        <DataCacheProvider>
          <App />
        </DataCacheProvider>
      </AuthProvider>
    </NotificationProvider>
  </React.StrictMode>,
)

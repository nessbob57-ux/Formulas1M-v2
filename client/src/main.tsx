import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { httpBatchLink } from '@trpc/client';
import { trpc } from './lib/trpc';
import './style.css';
import Dashboard from './pages/Dashboard';
import Home from './pages/Home';

const queryClient = new QueryClient();
const trpcClient = trpc.createClient({ links:[httpBatchLink({ url: import.meta.env.VITE_API_URL ?? 'http://localhost:3001/trpc', headers: { 'x-user-id': '1' } })] });
function App(){ const [screen,setScreen]=useState<'home'|'dash'>('home'); return screen === 'home' ? <Home onEnter={()=>setScreen('dash')}/> : <Dashboard onLogout={()=>setScreen('home')}/> }
createRoot(document.getElementById('root')!).render(<React.StrictMode><trpc.Provider client={trpcClient} queryClient={queryClient}><QueryClientProvider client={queryClient}><App /></QueryClientProvider></trpc.Provider></React.StrictMode>);

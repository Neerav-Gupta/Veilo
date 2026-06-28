import React from 'react';
import { Outlet } from 'react-router-dom';
import TopNav from './TopNav';

export default function Layout() {
  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{ background: 'var(--bg-base)' }}>
      <TopNav />
      <main className="flex-1 overflow-y-auto animate-fade-in" style={{ background: 'var(--bg-base)' }}>
        <Outlet />
      </main>
    </div>
  );
}

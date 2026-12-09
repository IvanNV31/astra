"use client";

import { ArrowRight, ChevronRight, Compass, LogOut, RefreshCw, Settings, ShieldCheck, UserRound } from "lucide-react";
import { useState } from "react";
import { OwnAvatar, ProfileForm } from "./profile-editor";
import { Modal } from "./ui";

export function AccountProfile({ name, username, onSettings, onDiscover, onSignOut }: {
  name: string; username: string; onSettings(): void; onDiscover(): void; onSignOut(): void;
}) {
  const [editing,setEditing] = useState(false);
  return <section className="account-profile" aria-label="Mi perfil">
    <header className="account-identity">
      <div className="account-cover" aria-hidden="true"><span>✦</span><span>✧</span><span>✦</span></div>
      <div className="account-avatar-row"><OwnAvatar className="account-avatar" name={name} />
        <span className="account-session"><ShieldCheck size={14} aria-hidden="true" />Sesión activa</span></div>
      <div className="account-bio"><p className="account-eyebrow">MI ESPACIO</p><h1 tabIndex={-1}>{name}</h1><p className="account-handle">@{username}</p>
        <p className="account-description">Un lugar para tus películas, series y anime.</p></div>
    </header>
    <button className="button" onClick={()=>setEditing(true)}>Editar perfil</button>
    {editing && <Modal title="Editar perfil básico" onClose={()=>setEditing(false)}><ProfileForm avatar /></Modal>}
    <section className="account-welcome" aria-labelledby="profile-ready"><span className="account-welcome-icon"><Compass size={25} aria-hidden="true" /></span>
      <div><h2 id="profile-ready">Tu perfil está listo</h2><p>Encuentra tu próxima historia y empieza a hacer Astra tuya.</p>
        <button className="account-discover" onClick={onDiscover}>Ir a Descubrir <ArrowRight size={16} aria-hidden="true" /></button></div>
    </section>
    <section className="account-options" aria-labelledby="account-options-title"><h2 id="account-options-title">Tu cuenta</h2>
      <div className="account-option-group"><button className="account-option" aria-label="Configuración" aria-describedby="account-settings-description" onClick={onSettings}><span className="account-option-icon"><Settings size={21} aria-hidden="true" /></span>
        <span><strong>Configuración</strong><small id="account-settings-description">Tu cuenta y apariencia</small></span><ChevronRight size={19} aria-hidden="true" /></button></div>
      <button className="account-signout" onClick={onSignOut}><LogOut size={19} aria-hidden="true" />Cerrar sesión</button>
      <p className="account-private"><ShieldCheck size={14} aria-hidden="true" />Tu perfil es privado.</p>
    </section>
  </section>;
}

export function ProfileError({ message, onRetry, onSignOut }: { message: string; onRetry(): void; onSignOut(): void }) {
  return <div className="astra" data-theme="light" data-surface="account"><main className="account-error-page">
    <a className="account-error-brand" href="#perfil">✦ Astra</a>
    <section className="account-error-card" aria-labelledby="profile-error-title"><span className="account-error-icon"><UserRound size={32} aria-hidden="true" /></span>
      <h1 id="profile-error-title" tabIndex={-1} ref={node => node?.focus()}>No pudimos abrir tu perfil</h1>
      <p role="alert">{message}</p>
      <button className="account-retry" onClick={onRetry}><RefreshCw size={17} aria-hidden="true" />Reintentar perfil</button>
      <button className="account-signout" onClick={onSignOut}><LogOut size={18} aria-hidden="true" />Cerrar sesión</button>
    </section>
  </main></div>;
}


import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";

import { signOut } from "firebase/auth";
import { auth } from "../firebase/Auth";

import DrReumaLogo from "../assets/DrReumaLogo.png";

import {
  FaHome,
  FaCalendarAlt,
  FaNotesMedical,
  FaUserPlus,
  FaFlask,
  FaGlobe,
  FaSignOutAlt,
  FaSyringe,
  FaBars,
  FaTimes
} from "react-icons/fa";

function AdminLayout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [menuAbierto, setMenuAbierto] = useState(false);

  /* =========================
     CERRAR SESIÓN
  ========================= */

  const handleLogout = async () => {
    const confirmar = window.confirm(
      "¿Estás seguro de que querés cerrar sesión?"
    );

    if (!confirmar) return;

    try {
      await signOut(auth);
      setMenuAbierto(false);
      navigate("/");
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
      alert("No se pudo cerrar la sesión.");
    }
  };

  /* =========================
     LINK ACTIVO
  ========================= */

  const isActive = (path) => {
    if (path === "/admin") {
      return location.pathname === "/admin" ? "active" : "";
    }

    return location.pathname.startsWith(path)
      ? "active"
      : "";
  };

  const cerrarMenu = () => {
    setMenuAbierto(false);
  };

  return (
    <div className="admin-layout-nuevo">

      {/* BOTÓN MÓVIL */}

      <button
        type="button"
        className="admin-sidebar-mobile-btn"
        onClick={() => setMenuAbierto(true)}
        aria-label="Abrir menú administrativo"
      >
        <FaBars />
      </button>

      {/* FONDO MÓVIL */}

      {menuAbierto && (
        <div
          className="admin-sidebar-overlay"
          onClick={cerrarMenu}
        />
      )}

      {/* SIDEBAR DERECHA */}

      <aside
        className={`admin-sidebar-derecha ${
          menuAbierto ? "abierta" : ""
        }`}
      >

        {/* CERRAR MENÚ EN CELULAR */}

        <button
          type="button"
          className="admin-sidebar-cerrar"
          onClick={cerrarMenu}
          aria-label="Cerrar menú"
        >
          <FaTimes />
        </button>

        {/* =====================================
            CABECERA COMPACTA
            WEB - LOGO - CERRAR SESIÓN
        ===================================== */}

        <div className="admin-sidebar-header admin-sidebar-header-compacta">

          {/* VER SITIO WEB */}

          <Link
            to="/"
            onClick={cerrarMenu}
            className="admin-sidebar-header-accion"
            title="Ver sitio web"
            aria-label="Ver sitio web"
          >
            <FaGlobe />
          </Link>

          {/* LOGO DR. REUMA */}

          <img
            src={DrReumaLogo}
            alt="Dr. Reuma"
            className="admin-sidebar-logo"
          />

          {/* CERRAR SESIÓN */}

          <button
            type="button"
            onClick={handleLogout}
            className="admin-sidebar-header-accion admin-sidebar-header-logout"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <FaSignOutAlt />
          </button>

          {/* NOMBRE DEL SISTEMA */}

          <div className="admin-sidebar-header-texto">
            <strong>DR. REUMA</strong>
            <span>Sistema Administrativo</span>
          </div>

        </div>

        {/* =====================================
            NAVEGACIÓN
        ===================================== */}

        <nav className="admin-sidebar-nav">

          <Link
            to="/admin"
            onClick={cerrarMenu}
            className={`admin-sidebar-link ${isActive("/admin")}`}
          >
            <FaHome />
            <span>Inicio</span>
          </Link>

          <Link
            to="/admin/citas"
            onClick={cerrarMenu}
            className={`admin-sidebar-link ${isActive("/admin/citas")}`}
          >
            <FaCalendarAlt />
            <span>Agenda</span>
          </Link>

          <Link
            to="/admin/historias"
            onClick={cerrarMenu}
            className={`admin-sidebar-link ${isActive("/admin/historias")}`}
          >
            <FaNotesMedical />
            <span>Historias clínicas</span>
          </Link>

          <Link
            to="/admin/pacientes"
            onClick={cerrarMenu}
            className={`admin-sidebar-link ${isActive("/admin/pacientes")}`}
          >
            <FaUserPlus />
            <span>Nuevo paciente</span>
          </Link>

          <Link
            to="/admin/biologicos"
            onClick={cerrarMenu}
            className={`admin-sidebar-link ${isActive("/admin/biologicos")}`}
          >
            <FaSyringe />
            <span>Biológicos</span>
          </Link>

          <Link
            to="/admin/laboratorios"
            onClick={cerrarMenu}
            className={`admin-sidebar-link ${isActive("/admin/laboratorios")}`}
          >
            <FaFlask />
            <span>Laboratorios</span>
          </Link>

        </nav>

      </aside>

      {/* =====================================
          CONTENIDO PRINCIPAL
      ===================================== */}

      <main className="admin-contenido-principal">
        {children}
      </main>

    </div>
  );
}

export default AdminLayout;

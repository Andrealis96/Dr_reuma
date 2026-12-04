import { useEffect, useState, useRef } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import esLocale from "@fullcalendar/core/locales/es";
import ModalCita from "../components/ModalCita";
import ModalDetalle from "../components/ModalDetalle";
import html2canvas from "html2canvas";
import logo from "../assets/DrReumaLogo.png";
import { useSearchParams } from "react-router-dom";
import {
  FaChevronLeft,
  FaChevronRight,
  FaPlus,
  FaWhatsapp,
  FaStethoscope,
  FaUserClock,
  FaSearch,
  FaFolderOpen,
  FaIdCard,
  FaCheck,
FaCalendarCheck,
FaUserTimes,
FaHourglassHalf,
  FaUsers, 
  FaVideo,
  FaEye,
  FaEyeSlash,
  FaLock,
  FaSun,
  FaCloudSun,
  FaStickyNote,
FaDownload,
FaPaperPlane,
  FaCheckCircle,
  FaCalendarAlt,
  FaClock,
  FaMapMarkerAlt,
  FaUserMd
} from "react-icons/fa";

import {
  collection,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
  setDoc,
  query,
  where,
  getDocs,
  getDocsFromServer,
  runTransaction
} from "firebase/firestore";

import Swal from "sweetalert2";
import { db } from "../firebase";
import { flushSync } from "react-dom";

// Solo campos no identificatorios en este documento público.
const refAgendaPublica = doc(db, "agendaPublicaV2", "config");
// Configuración PRIVADA: las excepciones por fecha solo afectan a las citas administrativas.
const refModalidadesAgendaAdmin = doc(db, "modalidadAgendaAdmin", "config");
const claveHorarioPublico = (fecha, hora) => `${fecha}_${String(hora || "").trim().slice(0, 5)}`;
const hoyPublico = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {timeZone: "America/Argentina/Salta", year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};
const mapaOrdenado = m => Object.fromEntries(Object.entries(m).sort(([a],[b]) => a.localeCompare(b)));
const cargarAgendaPublica = async () => {
  await runTransaction(db, async tx => {
    const config = await tx.get(refAgendaPublica);
    const hoy = hoyPublico();
    const [citas, dias, horas, viernes] = await Promise.all(
      ["citas", "bloqueosAgenda", "bloqueosHora", "viernesAgenda"].map(async n => {
        const snap = await getDocsFromServer(query(collection(db, n), where("fecha", ">=", hoy)));
        return snap.docs.map(d => d.data());
      })
    );
    const modalidadesPublicas = config.data()?.modalidades || {};
    const nuevo = {lista: true, ocupados: {}, bloqueados: {}, horasBloqueadas: {}, viernes: {}, modalidades: modalidadesPublicas};
    for (const d of citas) if (d.fecha && d.hora) nuevo.ocupados[claveHorarioPublico(d.fecha, d.hora)] = true;
    for (const d of dias) if (d.fecha && d.activo) nuevo.bloqueados[d.fecha] = true;
    for (const d of horas) if (d.fecha && d.hora && d.activo) nuevo.horasBloqueadas[claveHorarioPublico(d.fecha, d.hora)] = true;
    for (const d of viernes) if (d.fecha && ["mañana", "tarde"].includes(d.turno)) nuevo.viernes[d.fecha] = d.turno;
    const anterior = config.data() || {};
    const campos = ["ocupados", "bloqueados", "horasBloqueadas", "viernes"];
    if (!anterior.lista || campos.some(k => JSON.stringify(mapaOrdenado(anterior[k] || {})) !== JSON.stringify(mapaOrdenado(nuevo[k])))) {
      tx.set(refAgendaPublica, {...nuevo, ultimoTurno: anterior.ultimoTurno || {}});
    }
  });
};
// Los cambios en horarios y las escrituras privadas se confirman juntos.
const cambiarAgendaPublica = async (fn) => runTransaction(db, async tx => {
  const snap = await tx.get(refAgendaPublica);
  if (!snap.exists() || !snap.data().lista) throw new Error("La agenda pública todavía se está sincronizando. Volvé a intentar.");
  const config = snap.data();
  await fn(tx, config);
  tx.update(refAgendaPublica, {ocupados: config.ocupados, bloqueados: config.bloqueados, horasBloqueadas: config.horasBloqueadas, viernes: config.viernes});
});
const guardarCitaConHorario = async (id, datos) => {
  const citaRef = id ? doc(db, "citas", id) : doc(collection(db, "citas"));
  await cambiarAgendaPublica(async (tx, cfg) => {
    const anterior = id ? await tx.get(citaRef) : null;
    if (id && !anterior.exists()) throw new Error("La cita ya no existe.");
    const vieja = anterior?.data();
    const nuevaClave = claveHorarioPublico(datos.fecha, datos.hora);
    const antiguaClave = vieja ? claveHorarioPublico(vieja.fecha, vieja.hora) : "";
    
if (nuevaClave !== antiguaClave && cfg.ocupados[nuevaClave]) {

  // Verificar si realmente existe una cita en ese horario.
  const citasDeEseDia = await getDocsFromServer(
    query(
      collection(db, "citas"),
      where("fecha", "==", datos.fecha)
    )
  );

  const ocupadaRealmente = citasDeEseDia.docs.some((d) =>
    d.id !== id &&
    claveHorarioPublico(d.data().fecha, d.data().hora) === nuevaClave
  );

  if (ocupadaRealmente) {
    throw new Error("El horario ya está ocupado.");
  }

  // No existe ninguna cita real en ese horario.
  // Corregir la marca antigua de ocupado.
  delete cfg.ocupados[nuevaClave];

}

    if (nuevaClave !== antiguaClave && (cfg.bloqueados[datos.fecha] || cfg.horasBloqueadas[nuevaClave])) throw new Error("El horario está bloqueado.");
    if (antiguaClave && antiguaClave !== nuevaClave) {
      const mismos = await getDocsFromServer(query(collection(db, "citas"), where("fecha", "==", vieja.fecha)));
      if (!mismos.docs.some(d => d.id !== id && claveHorarioPublico(d.data().fecha, d.data().hora) === antiguaClave)) delete cfg.ocupados[antiguaClave];
    }
    cfg.ocupados[nuevaClave] = true;
        if (id) tx.update(citaRef, datos);
    else tx.set(citaRef, {...datos, createdAt: new Date()});
  });

  return citaRef.id;
};
const eliminarCitaConHorario = async id => cambiarAgendaPublica(async (tx, cfg) => {
  const ref = doc(db, "citas", id);
  const snap = await tx.get(ref);
  if (!snap.exists()) throw new Error("La cita ya no existe. Actualizá la Agenda antes de volver a intentar.");
  const d = snap.data();
  const clave = claveHorarioPublico(d.fecha, d.hora);
  const mismos = await getDocsFromServer(query(collection(db, "citas"), where("fecha", "==", d.fecha)));
  if (!mismos.docs.some(x => x.id !== id && claveHorarioPublico(x.data().fecha, x.data().hora) === clave)) delete cfg.ocupados[clave];
  tx.delete(ref);
});

function Citas() {

  const [
  searchParams,
  setSearchParams
] = useSearchParams();
  const calendarRef = useRef(null);
  const primeraCargaCitasRef = useRef(true);
  const [citasDB, setCitasDB] = useState(() => {
  try {
    const cache = localStorage.getItem("drreuma_citas_cache");
    return cache ? JSON.parse(cache) : [];
  } catch (error) {
    return [];
  }
});


const [historiasPacientes, setHistoriasPacientes] = useState(() => {
  try {
    const cache = localStorage.getItem("drreuma_historias_cache");
    return cache ? JSON.parse(cache) : [];
  } catch (error) {
    return [];
  }
});

const [eventos, setEventos] = useState([]);

const [relojEstadosCitas, setRelojEstadosCitas] = useState(
  Date.now()
);

useEffect(() => {

  const intervalo = setInterval(() => {

    setRelojEstadosCitas(
      Date.now()
    );

  }, 60000);


  return () =>
    clearInterval(intervalo);

}, []);

  const [showModal, setShowModal] = useState(false);
  const [citaEditar, setCitaEditar] = useState(null);
  const [modalidadesDiaAdmin, setModalidadesDiaAdmin] = useState({});
  const [guardandoModalidadDia, setGuardandoModalidadDia] = useState(false);
  const [mesCalendario, setMesCalendario] = useState(() => {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
  });

  const [fechaTablaCitas, setFechaTablaCitas] = useState(() => {
  const hoy = new Date();

  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, "0");
  const dia = String(hoy.getDate()).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
});

  const [mostrarCitaGuardada, setMostrarCitaGuardada] = useState(false);
  const [mensajeCitaGuardada, setMensajeCitaGuardada] = useState("CITA AGENDADA");
  const [mostrarConfirmacionEstado, setMostrarConfirmacionEstado] = useState(false);
  const [mensajeConfirmacionEstado, setMensajeConfirmacionEstado] = useState("");

  const [diaSeleccionado, setDiaSeleccionado] = useState(null);
  const normalizarHora = (h) => h?.slice(0,5);
  const [fechaSeleccionada, setFechaSeleccionada] = useState(null);
  const [horaPreseleccionada, setHoraPreseleccionada] = useState(null);
  const [busquedaPaciente, setBusquedaPaciente] = useState(""); 
  const [horariosDisponibles, setHorariosDisponibles] = useState([]);
  const [showModalBloqueo, setShowModalBloqueo] = useState(false);
  const [motivoBloqueo, setMotivoBloqueo] = useState("");
  const detalleDiaRef = useRef(null);

  //variable para bloquear viernes
  const [viernesAgenda, setViernesAgenda] = useState([]);
  const [bloqueos, setBloqueos] = useState([]);
  const [bloqueosHora, setBloqueosHora] = useState([]);
  const [showDetalle, setShowDetalle] = useState(false);
  const [citaSeleccionada, setCitaSeleccionada] = useState(null);
  const [citaTablaSeleccionadaId, setCitaTablaSeleccionadaId] = useState(null);
  
  
const [citaDestacada, setCitaDestacada] = useState(null);
const ultimoScrollCitaRef = useRef(null);

// Quitar el resaltado después de 30 segundos.
useEffect(() => {
  if (!citaDestacada) return;

  const t = setTimeout(() => {
    setCitaDestacada(actual =>
      actual?.marca === citaDestacada.marca ? null : actual
    );
  }, 30000);

  return () => clearTimeout(t);
}, [citaDestacada]);

// Esperar a que Firebase muestre la cita y desplazarse a ella.
useEffect(() => {
  if (!citaDestacada || diaSeleccionado !== citaDestacada.fecha) return;

  const cargada = citasDB.some(c =>
    c.id === citaDestacada.id &&
    c.fecha === citaDestacada.fecha &&
    String(c.hora || "").slice(0, 5) === citaDestacada.hora
  );

  if (!cargada || ultimoScrollCitaRef.current === citaDestacada.marca) {
    return;
  }

  const t = setTimeout(() => {
    const tarjeta = document.getElementById(
      `agenda-cita-${citaDestacada.id}`
    );

    if (!tarjeta) return;

    ultimoScrollCitaRef.current = citaDestacada.marca;

    tarjeta.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }, 180);

  return () => clearTimeout(t);
}, [citasDB, diaSeleccionado, citaDestacada]);

  
  
  //notas 
  const [notasAgenda, setNotasAgenda] = useState([]);
  const [showModalNota, setShowModalNota] = useState(false);
  const [notaDia, setNotaDia] = useState("");
  
  //imagen cita
  const comprobanteRef = useRef(null);
  const [citaParaDescargar, setCitaParaDescargar] = useState(null);
  const [descargandoComprobante, setDescargandoComprobante] = useState(false); 
  const [previewComprobanteUrl, setPreviewComprobanteUrl] = useState(null);
  const [previewComprobanteFile, setPreviewComprobanteFile] = useState(null);
  const [citaComprobanteActual, setCitaComprobanteActual] = useState(null);

  // ================= FIRESTORE =================
const notificarNuevaCitaWeb = (cita) => {

  if (!cita?.id) return;

  const STORAGE_KEY = "drreuma_citas_web_notificadas";

  // ==========================================
  // LEER CITAS QUE YA FUERON NOTIFICADAS
  // ==========================================

  let citasNotificadas = [];

  try {
    citasNotificadas = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );
  } catch (error) {
    citasNotificadas = [];
  }


  // ==========================================
  // SI YA LA NOTIFICAMOS, NO HACER NADA
  // ==========================================

  if (citasNotificadas.includes(cita.id)) {
    return;
  }


  // ==========================================
  // MARCARLA COMO NOTIFICADA ANTES DE SONAR
  // ==========================================

  const nuevasNotificadas = [
    ...citasNotificadas,
    cita.id
  ];

  // Dejamos máximo las últimas 300
  const listaFinal =
    nuevasNotificadas.slice(-300);

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(listaFinal)
    );
  } catch (error) {
    console.warn(
      "No se pudo guardar la notificación:",
      error
    );
  }


  // ==========================================
  // DATOS DE LA CITA
  // ==========================================

  const nombre =
    capitalizarNombre(
      cita.nombre || "Paciente"
    );

  const fecha =
    cita.fecha || "-";

  const hora =
    cita.hora || "-";


  // ==========================================
  // TOAST
  // ==========================================

  Swal.fire({
    toast: true,
    position: "top-end",
    icon: "info",

    title: "Nueva cita web",

    text: `${nombre} · ${fecha} · ${hora} hs`,

    showConfirmButton: false,

    timer: 7000,

    timerProgressBar: true
  });


  // ==========================================
  // SONIDO
  // ==========================================

  try {

    const AudioContext =
      window.AudioContext ||
      window.webkitAudioContext;

    const audioCtx =
      new AudioContext();

    const oscillator =
      audioCtx.createOscillator();

    const gainNode =
      audioCtx.createGain();


    oscillator.connect(gainNode);

    gainNode.connect(
      audioCtx.destination
    );


    oscillator.frequency.value =
      880;

    gainNode.gain.value =
      0.06;


    oscillator.start();

    oscillator.stop(
      audioCtx.currentTime + 0.18
    );


  } catch (error) {

    console.warn(
      "No se pudo reproducir sonido de notificación:",
      error
    );

  }


  // ==========================================
  // NOTIFICACIÓN DEL NAVEGADOR
  // ==========================================

  if (
    "Notification" in window &&
    Notification.permission === "granted"
  ) {

    new Notification(
      "Nueva cita web - Dr. Reuma",
      {
        body:
          `${nombre} - ${fecha} ${hora} hs`
      }
    );

  }

};
useEffect(() => {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
}, []);

useEffect(() => {
  const unsubscribe = onSnapshot(collection(db, "citas"), (snapshot) => {
    const datos = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    }));

    setCitasDB(datos);

    try {
      localStorage.setItem("drreuma_citas_cache", JSON.stringify(datos));
    } catch (error) {
      console.warn("No se pudo guardar cache de citas:", error);
    }

    if (primeraCargaCitasRef.current) {
      primeraCargaCitasRef.current = false;
      return;
    }

    snapshot.docChanges().forEach((change) => {
      if (change.type !== "added") return;

      const citaNueva = {
        id: change.doc.id,
        ...change.doc.data()
      };

      if (citaNueva.origen === "web") {
        notificarNuevaCitaWeb(citaNueva);
      }
    });
  });

  return () => unsubscribe();
}, []);

useEffect(() => {

  const citaId =
    searchParams.get("detalle");


  if (
    !citaId ||
    citasDB.length === 0
  ) {
    return;
  }


  const cita =
    citasDB.find(
      c => c.id === citaId
    );


  if (!cita) {
    return;
  }


  setCitaTablaSeleccionadaId(
    cita.id
  );

  setCitaSeleccionada(
    cita
  );

  setShowDetalle(
    true
  );


  /* Quitamos el parámetro para que
     no vuelva a abrirse al cerrar */

  setSearchParams(
    {},
    {
      replace: true
    }
  );


}, [
  citasDB,
  searchParams,
  setSearchParams
]);

// Solo un documento privado para las excepciones de modalidad por día.
// No se publica en agendaPublicaV2/config y no añade consultas de colecciones completas.
useEffect(() => {
  const unsub = onSnapshot(
    refModalidadesAgendaAdmin,
    (snap) => {
      const dias = snap.exists() ? snap.data()?.dias : {};
      setModalidadesDiaAdmin(
        dias && typeof dias === "object" && !Array.isArray(dias) ? dias : {}
      );
    },
    (error) => console.error("No se pudieron cargar modalidades administrativas:", error)
  );
  return () => unsub();
}, []);

useEffect(() => {
  const unsub = onSnapshot(collection(db, "historiasClinicas"), (snap) => {
    const data = snap.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }));

    setHistoriasPacientes(data);

    try {
      localStorage.setItem("drreuma_historias_cache", JSON.stringify(data));
    } catch (error) {
      console.warn("No se pudo guardar cache de historias:", error);
    }
  });

  return () => unsub();
}, []);

useEffect(() => {

  const eventosCitas =
    citasDB.map((c) => {

      const estado =
        obtenerEstadoCitaTexto(c);


      const clases = [
        `evento-${c.tipo}`
      ];


      /* ============================
        NO ASISTIÓ
      ============================ */

      if (
        estado === "No asistió"
      ) {

        clases.push(
          "evento-no-asistio"
        );

      }


      return {

        id:
          c.id,

       title: capitalizarNombre(c.nombre || ""),

        start:
          `${c.fecha}T${c.hora}`,

        classNames:
          clases,

        extendedProps: {

          ...c,

          estadoVisual:
            estado,

          tipoEvento:
            "cita"

        }

      };

    });


  const eventosHorasBloqueadas =
    bloqueosHora
      .filter(
        (b) => b.activo
      )
      .map(
        (b) => ({

          id:
            `bloqueo-hora-${b.id}`,

          title:
            "Bloqueada",

          start:
            `${b.fecha}T${normalizarHora(
              b.hora
            )}`,

          classNames:
            [
              "evento-hora-bloqueada"
            ],

          extendedProps: {

            ...b,

            tipoEvento:
              "bloqueoHora"

          }

        })
      );


  setEventos([
    ...eventosCitas,
    ...eventosHorasBloqueadas
  ]);


}, [
  citasDB,
  bloqueosHora,
  historiasPacientes,
  relojEstadosCitas
]);

useEffect(() => {
  if (!diaSeleccionado) return;

  const horarios = obtenerHorariosDisponibles(diaSeleccionado);
  setHorariosDisponibles(horarios);
}, [diaSeleccionado, citasDB, viernesAgenda, bloqueos, bloqueosHora, modalidadesDiaAdmin]);

useEffect(() => {
  const unsub = onSnapshot(collection(db, "bloqueosAgenda"), (snap) => {
    const data = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    setBloqueos(data);
  });

  return () => unsub();
}, []);

//useEffect para viernes bloqueado 
useEffect(() => {
  const unsub = onSnapshot(collection(db, "viernesAgenda"), (snap) => {
    const data = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    setViernesAgenda(data);
  });

  return () => unsub();
}, []);
//para notas
useEffect(() => {
  const unsub = onSnapshot(collection(db, "notasAgenda"), (snap) => {
    const data = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    setNotasAgenda(data);
  });

  return () => unsub();
}, []);

useEffect(() => {
  const unsub = onSnapshot(collection(db, "bloqueosHora"), (snap) => {
    const data = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    setBloqueosHora(data);
  });

  return () => unsub();
}, []);

  // IMPORTANTE: No reconstruir toda la agenda pública por cada onSnapshot.
  // Antes se releían desde el servidor cuatro colecciones completas cada vez
  // que cambiaban las citas o los bloqueos; el costo se multiplicaba por pestaña.
  // Los cambios realizados aquí ya actualizan agendaPublicaV2/config mediante
  // cambiarAgendaPublica(), en la misma transacción de la operación.
  // La reconstrucción integral queda disponible solo de forma manual.
  const [sincronizandoAgendaWeb, setSincronizandoAgendaWeb] = useState(false);

  const sincronizarAgendaWebManual = async () => {
    if (sincronizandoAgendaWeb) return;

    const confirmacion = await Swal.fire({
      icon: "warning",
      title: "Reconstruir horarios públicos",
      text: "Esta reparación releerá los turnos y bloqueos futuros de Firebase. Usala solo si la disponibilidad pública está desactualizada y no hay reservas en curso.",
      showCancelButton: true,
      confirmButtonText: "Reconstruir una vez",
      cancelButtonText: "Cancelar"
    });
    if (!confirmacion.isConfirmed) return;

    setSincronizandoAgendaWeb(true);
    try {
      await cargarAgendaPublica();
      await Swal.fire({icon: "success", title: "Horarios públicos revisados", text: "Se completó la sincronización manual."});
    } catch (error) {
      console.error("Error reconstruyendo la agenda pública:", error);
      await Swal.fire({icon: "error", title: "No se pudo sincronizar", text: error.message || "Revisá la conexión o la cuota de Firebase."});
    } finally {
      setSincronizandoAgendaWeb(false);
    }
  };

  // ================= HORARIOS =================
  const generarHorarios = (inicio, fin) => {
    const horarios = [];
    let [h, m] = inicio.split(":").map(Number);
    const [hFin, mFin] = fin.split(":").map(Number);

    while (h < hFin || (h === hFin && m < mFin)) {
      horarios.push(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
      );

      m += 30;
      if (m >= 60) {
        m = 0;
        h++;
      }
    }

    return horarios;
  };

  const diaEstaBloqueado = (fecha) => {
  return bloqueos.some(b => b.fecha === fecha && b.activo);
};

const horaEstaBloqueada = (fecha, hora) => {
  return bloqueosHora.some(
    (b) =>
      b.fecha === fecha &&
      normalizarHora(b.hora) === normalizarHora(hora) &&
      b.activo
  );
};

const toggleBloqueoDia = async () => {
  if (!diaSeleccionado) return;

  const bloqueoActivo = bloqueos.find(
    b => b.fecha === diaSeleccionado && b.activo
  );

  // Si ya está bloqueado: desbloquea directo
  if (bloqueoActivo) {
    await cambiarAgendaPublica(async (tx, cfg) => {
      const mismos = await getDocsFromServer(query(collection(db, "bloqueosAgenda"), where("fecha", "==", diaSeleccionado)));
      tx.update(doc(db, "bloqueosAgenda", bloqueoActivo.id), {activo: false});
      if (!mismos.docs.some(d => d.id !== bloqueoActivo.id && d.data().activo)) delete cfg.bloqueados[diaSeleccionado];
    });

return;
  }

  // Si está disponible: abre modal para escribir motivo
  setMotivoBloqueo("");
  setShowModalBloqueo(true);
};

const guardarBloqueoDia = async () => {
  const motivo = motivoBloqueo || "Sin motivo especificado";

  setShowModalBloqueo(false);
  setMotivoBloqueo("");

  await cambiarAgendaPublica(async (tx, cfg) => {
    tx.set(doc(collection(db, "bloqueosAgenda")), {fecha: diaSeleccionado, activo: true, motivo, createdAt: new Date()});
    cfg.bloqueados[diaSeleccionado] = true;
  });
};

const obtenerHorariosDisponibles = (fecha) => {
   if (diaEstaBloqueado(fecha)) {
    return [];
  }
  const [y, m, d] = fecha.split("-").map(Number);
  const day = new Date(y, m - 1, d).getDay();

  let base = [];

  // Excepción para el día: solo turnos virtuales de 15:30 a 19:00.
  // Los sábados SIN excepción mantienen sus horarios habituales.
  if (modalidadesDiaAdmin[fecha] === "virtual") {
    base = ["15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"];
  }
  else if (modalidadesDiaAdmin[fecha] === "presencial" && day === 6) {
    base = ["15:00", "15:30", "16:00", "16:30", "17:00", "17:30"];
  }
  else if (day === 1 || day === 2 || day === 3) {
  base = generarHorarios("15:00", "18:00");
  base.unshift("14:45"); // lo agrega al inicio
}
  else if (day === 4)
    base = ["09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:20"];
  //horarios viernes


else if (day === 5) {
  const configViernes = getConfiguracionViernes(fecha);

  // Sin turno seleccionado, viernes no habilitado
  if (!configViernes) {
    return [];
  }

  // VIERNES POR LA MAÑANA
  if (configViernes.turno === "mañana") {
    base = [
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "12:00",
      "12:30",
      "13:20",
    ];
  }

  // VIERNES POR LA TARDE
  else if (configViernes.turno === "tarde") {
    base = [
      "14:45",
      "15:00",
      "15:30",
      "16:00",
      "16:30"
    ];
  }

  else {
    return [];
  }
}

 
  else if (day === 6)
    base = generarHorarios("08:00", "13:00");
  else
    return [];

  const ocupados = citasDB
    .filter(c => c.fecha === fecha)
    .map(c => String(c.hora).trim().slice(0, 5));
return base.filter(
  h =>
    !ocupados.includes(h.trim().slice(0, 5)) &&
    !horaEstaBloqueada(fecha, h)
);
};


//funcion para viernes bloqueado
const getConfiguracionViernes = (fecha) => {
  return viernesAgenda.find(v => v.fecha === fecha);
};

const cambiarTurnoViernes = async (turno) => {
  if (!diaSeleccionado) return;

  const existente = getConfiguracionViernes(diaSeleccionado);

  await cambiarAgendaPublica(async (tx, cfg) => {
    if (existente) tx.update(doc(db, "viernesAgenda", existente.id), {turno});
    else tx.set(doc(collection(db, "viernesAgenda")), {fecha: diaSeleccionado, turno, createdAt: new Date()});
    if (["mañana", "tarde"].includes(turno)) cfg.viernes[diaSeleccionado] = turno;
    else delete cfg.viernes[diaSeleccionado];
  });
};

  // ================= PACIENTES =================
  const pacientesDelDia = citasDB
    .filter(c => c.fecha === diaSeleccionado)
    .sort((a, b) => a.hora.localeCompare(b.hora));
  
  const bloqueosHoraDelDia = bloqueosHora
  .filter(b => b.fecha === diaSeleccionado && b.activo)
  .map(b => ({
    id: b.id,
    hora: normalizarHora(b.hora),
    tipo: "bloqueoHora"
  }));

const agendaDelDia = [
  ...pacientesDelDia.map(c => ({
    tipo: "cita",
    hora: normalizarHora(c.hora),
    data: c
  })),

  ...bloqueosHoraDelDia.map(b => ({
    tipo: "bloqueoHora",
    hora: normalizarHora(b.hora),
    data: b
  }))
].sort((a, b) => a.hora.localeCompare(b.hora));

const convertirISOADateLocal = (fechaISO) => {
  if (!fechaISO) return new Date();

  const [anio, mes, dia] = fechaISO.split("-").map(Number);

  return new Date(anio, mes - 1, dia);
};


const formatearFechaCita = (fecha) => {
  if (!fecha) return "-";

  const partes = fecha.split("-");
  if (partes.length !== 3) return fecha;

  const [anio, mes, dia] = partes.map(Number);
  const fechaLocal = new Date(anio, mes - 1, dia);

  if (
    fechaLocal.getFullYear() !== anio ||
    fechaLocal.getMonth() !== mes - 1 ||
    fechaLocal.getDate() !== dia
  ) {
    return fecha;
  }

  const diaSemana = fechaLocal
    .toLocaleDateString("es-AR", { weekday: "long" })
    .toUpperCase();

  const fechaCorta =
    `${String(dia).padStart(2, "0")}/` +
    `${String(mes).padStart(2, "0")}/` +
    `${String(anio).slice(-2)}`;

  return `${diaSemana} ${fechaCorta}`;
};


const fechaISODesdeDate = (fecha) => {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
};



// Contadores: citas (no bloqueos) del mes VISIBLE en el calendario.
// Se usa la lista que Agenda ya tiene en memoria: CERO lecturas adicionales.
const resumenMensual = citasDB.reduce(
  (total, cita) => {
    if (!String(cita.fecha || "").startsWith(`${mesCalendario}-`)) return total;
    if (cita.tipo === "virtual") total.virtuales += 1;
    else total.presenciales += 1;
    return total;
  },
  { presenciales: 0, virtuales: 0 }
);

const nombreMesCalendario = new Date(`${mesCalendario}-01T12:00:00`)
  .toLocaleDateString("es-AR", { month: "long", year: "numeric" });

const obtenerTipoCitaPorFecha = (fecha) => {
  if (!fecha) return "presencial";
  const excepcion = modalidadesDiaAdmin[fecha];
  if (excepcion === "virtual" || excepcion === "presencial") return excepcion;

  const [anio, mes, dia] = fecha.split("-").map(Number);
  const fechaLocal = new Date(anio, mes - 1, dia);
  return fechaLocal.getDay() === 6 ? "virtual" : "presencial";
};

// Configuración por día: solo se aplica por defecto a las NUEVAS citas de administración.
// Las citas ya creadas nunca se cambian automáticamente.
const guardarModalidadDiaAdmin = async (modalidad) => {
  if (!diaSeleccionado || guardandoModalidadDia) return;
  if (!["automatico", "presencial", "virtual"].includes(modalidad)) return;

  setGuardandoModalidadDia(true);
  try {
    // Un cambio del día se publica en ambas configuraciones EN LA MISMA transacción.
    // En el documento público solo se comparte la fecha y la modalidad, nunca datos clínicos.
    const fechaElegida = diaSeleccionado;
    await runTransaction(db, async (tx) => {
      const publico = await tx.get(refAgendaPublica);
      if (!publico.exists() || !publico.data()?.lista) {
        throw new Error("La disponibilidad web no está inicializada.");
      }
      tx.set(refModalidadesAgendaAdmin, {
        dias: { [fechaElegida]: modalidad }
      }, { merge: true });
      tx.update(refAgendaPublica, {
        modalidades: {
          ...(publico.data()?.modalidades || {}),
          [fechaElegida]: modalidad
        }
      });
    });
  } catch (error) {
    console.error("Error al guardar modalidad del día:", error);
    await Swal.fire({
      icon: "error",
      title: "No se pudo cambiar la modalidad",
      text: "Revisá la conexión a Firebase y volvé a intentar."
    });
  } finally {
    setGuardandoModalidadDia(false);
  }
};

const cambiarDiaTablaCitas = (dias) => {
  const fechaActual = convertirISOADateLocal(fechaTablaCitas);
  fechaActual.setDate(fechaActual.getDate() + dias);

  setFechaTablaCitas(fechaISODesdeDate(fechaActual));
};

const irAHoyTablaCitas = () => {
  setFechaTablaCitas(fechaISODesdeDate(new Date()));
};

const formatearFechaTablaCitas = (fechaISO) => {
  return convertirISOADateLocal(fechaISO)
    .toLocaleDateString("es-AR", {
      weekday: "long",
      day: "numeric",
      month: "numeric",
      year: "numeric"
    })
    .replace(",", "")
    .replace(/^./, (letra) => letra.toUpperCase());
};

const esTablaCitasDeHoy = fechaTablaCitas === fechaISODesdeDate(new Date());

const tituloTablaCitas = esTablaCitasDeHoy
  ? "TURNOS HOY"
  : ` ${formatearFechaTablaCitas(fechaTablaCitas).toUpperCase()}`;

const pacientesHoy = citasDB
  .filter((c) => c.fecha === fechaTablaCitas)
  .sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));

const limpiarDniCita = (valor = "") => {
  return valor.toString().replace(/\D/g, "").trim();
};

const obtenerDniCita = (cita = {}) => {
  return limpiarDniCita(
    cita.Dni ||
    cita.dni ||
    cita.DNI ||
    cita.documento ||
    cita.numeroDocumento ||
    ""
  );
};

const normalizarNombreCita = (valor = "") => {
  return valor
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
};


const buscarPacienteHistoriaPorCita = (cita = {}) => {
  const historiaId =
    cita.historiaClinicaId || cita.pacienteId || "";

  // Primero buscar por identificador único.
  if (historiaId) {
    return (
      historiasPacientes.find((p) => p.id === historiaId) ||
      null
    );
  }

  // Para citas antiguas, buscar por DNI.
  const dniCita = obtenerDniCita(cita);

  if (!dniCita) return null;

  const coincidencias = historiasPacientes.filter(
    (p) => obtenerDniCita(p) === dniCita
  );

  // No asociar si existen historias duplicadas.
  return coincidencias.length === 1
    ? coincidencias[0]
    : null;
};



const buscarOCrearHistoriaDesdeCita = async (dataCita = {}) => {
  const dniLimpio = obtenerDniCita(dataCita);

  const idDirecto =
    dataCita.historiaClinicaId ||
    dataCita.pacienteId ||
    "";

  // 1. Verificar si la cita ya está vinculada.
  if (idDirecto) {
    const historiaDirecta = await getDoc(
      doc(db, "historiasClinicas", idDirecto)
    );

    if (!historiaDirecta.exists()) {
      throw new Error(
        "La historia clínica vinculada no existe. Revisá el paciente antes de guardar."
      );
    }

    const dniExistente = obtenerDniCita(
      historiaDirecta.data()
    );

    if (
      dniLimpio &&
      dniExistente &&
      dniLimpio !== dniExistente
    ) {
      throw new Error(
        "El DNI de la cita no coincide con la historia vinculada."
      );
    }

    return idDirecto;
  }

  // 2. No crear fichas sin DNI.
  if (!dniLimpio) {
    throw new Error(
      "Se necesita un DNI para vincular la historia clínica."
    );
  }

  // 3. Buscar pacientes existentes por DNI.
  const consultaHistorias = query(
    collection(db, "historiasClinicas"),
    where("dni", "==", dniLimpio)
  );

  const resultado = await getDocs(consultaHistorias);

  if (resultado.size > 1) {
    throw new Error(
      "Existen varias historias con este DNI. Revisalas antes de continuar."
    );
  }

  if (resultado.size === 1) {
    return resultado.docs[0].id;
  }

  // 4. Crear una ficha nueva con todos los campos.
  const nombres = String(
    dataCita.nombres || dataCita.nombre || ""
  ).trim();

  const apellidos = String(
    dataCita.apellidos || ""
  ).trim();

  const nombreCompleto = [nombres, apellidos]
    .filter(Boolean)
    .join(" ");

  const nuevaHistoria = await addDoc(
    collection(db, "historiasClinicas"),
    {
      nombres,
      apellidos,
      nombre: nombreCompleto,

      dni: dniLimpio,

      telefono: limpiarTelefono10(
        dataCita.telefono || ""
      ),

      fechaNacimiento:
        dataCita.fechaNacimiento || "",

      obraSocial:
        dataCita.obraSocial || "",

      numeroCredencial:
        dataCita.numeroCredencial || "",

      sexo: dataCita.sexo || "",

      cantidadConsultas: 0,
      diagnosticosResumen: [],
      ultimaConsultaTexto: "",
      ultimaConsultaAtMillis: 0,

      origen: "agenda",
      origenRegistro: "agenda",

      creado: new Date()
    }
  );

  return nuevaHistoria.id;
};


const abrirHistoriaClinicaDesdeAgenda = async (cita, e) => {
  e?.stopPropagation();

  try {
    const historiaId = await buscarOCrearHistoriaDesdeCita(cita);

    if (!historiaId) {
      Swal.fire("Aviso", "No se pudo abrir la historia clínica.", "warning");
      return;
    }

    window.location.href = `/admin/historia/${historiaId}`;
  } catch (error) {
    console.error("Error abriendo historia clínica:", error);
    Swal.fire("Error", "No se pudo abrir la historia clínica.", "error");
  }
};

const sonLaMismaPersonaCita = (citaA, citaB) => {
  const historiaA = citaA?.historiaClinicaId || citaA?.pacienteId || "";
  const historiaB = citaB?.historiaClinicaId || citaB?.pacienteId || "";

  if (historiaA && historiaB && historiaA === historiaB) {
    return true;
  }


  const dniA = obtenerDniCita(citaA);
  const dniB = obtenerDniCita(citaB);

  if (dniA && dniB && dniA === dniB) {
    return true;
  }

  const nombreA = normalizarNombreCita(citaA?.nombre || "");
  const nombreB = normalizarNombreCita(citaB?.nombre || "");

  return nombreA && nombreB && nombreA === nombreB;
};

const obtenerMillisCita = (cita = {}) => {
  const fecha = cita.fecha || "1900-01-01";
  const hora = cita.hora || "00:00";

  const fechaDate = new Date(`${fecha}T${hora}`);

  return isNaN(fechaDate.getTime()) ? 0 : fechaDate.getTime();
};

const obtenerNumeroCitaPaciente = (cita) => {
  if (!cita) return 1;

  const pacienteHistoria = buscarPacienteHistoriaPorCita(cita);

  if (pacienteHistoria) {
    const consultasRegistradas = Number(pacienteHistoria.cantidadConsultas || 0);
    const consultaGuardadaEseDia = pacienteTieneConsultaEnFechaCita(cita);

    if (consultaGuardadaEseDia) {
      return Math.max(consultasRegistradas, 1);
    }

    return consultasRegistradas + 1;
  }

  const citasPaciente = citasDB
    .filter((c) => sonLaMismaPersonaCita(c, cita))
    .sort((a, b) => obtenerMillisCita(a) - obtenerMillisCita(b));

  const posicion = citasPaciente.findIndex((c) => c.id === cita.id);

  return posicion === -1 ? 1 : posicion + 1;
};

const confirmarCita = async (cita) => {
  if (!cita?.id) return;

  await updateDoc(doc(db, "citas", cita.id), {
    estadoCita: "confirmado",

    // Compatibilidad con lo anterior
    estadoConfirmacion: "confirmado",
    estadoAsistencia: "pendiente"
  });

  setCitaSeleccionada((prev) =>
    prev?.id === cita.id
      ? {
          ...prev,
          estadoCita: "confirmado",
          estadoConfirmacion: "confirmado",
          estadoAsistencia: "pendiente"
        }
      : prev
  );
};

const confirmarCitaDesdeDetalle = async (cita) => {
  if (!cita?.id) return;

  await confirmarCita(cita);

  setShowDetalle(false);
  setMensajeConfirmacionEstado("CITA CONFIRMADA");
  setMostrarConfirmacionEstado(true);

  setTimeout(() => {
    setMostrarConfirmacionEstado(false);
    setMensajeConfirmacionEstado("");
  }, 1800);
};

const textoNumeroCitaPaciente = (numero) => {
  if (numero === 1) return "Primera vez";
  if (numero === 2) return "Segunda vez";
  if (numero === 3) return "Tercera vez";

  return `${numero}ª vez`;
};

const obtenerHoyLocal = () => {
  const ahora = new Date();
  const offset = ahora.getTimezoneOffset();

  return new Date(ahora.getTime() - offset * 60000)
    .toISOString()
    .split("T")[0];
};

const pacienteTieneConsultaEnFechaCita = (cita) => {
  const pacienteHistoria = buscarPacienteHistoriaPorCita(cita);

  if (!pacienteHistoria?.ultimaConsultaAtMillis) return false;
  if (!cita?.fecha) return false;

  const fechaUltimaConsulta = fechaISODesdeDate(
    new Date(Number(pacienteHistoria.ultimaConsultaAtMillis))
  );

  return fechaUltimaConsulta === cita.fecha;
};

const HORAS_GRACIA_NO_ASISTIO = 2;

const citaYaPaso = (cita) => {

  if (
    !cita?.fecha ||
    !cita?.hora
  ) {
    return false;
  }

  const hora =
    normalizarHora(cita.hora);

  const fechaHoraCita =
    new Date(
      `${cita.fecha}T${hora}:00`
    );

  if (
    Number.isNaN(
      fechaHoraCita.getTime()
    )
  ) {
    return false;
  }

  const limiteNoAsistio =
    fechaHoraCita.getTime() +
    HORAS_GRACIA_NO_ASISTIO *
      60 *
      60 *
      1000;

  return (
    Date.now() >=
    limiteNoAsistio
  );
};


const obtenerEstadoCitaTexto = (cita) => {
  // 1. Tiene consulta realmente guardada ese día
  if (pacienteTieneConsultaEnFechaCita(cita)) {
    return "Asistió";
  }

  // 2. Fue marcada explícitamente como asistida
  if (
    cita.estadoCita === "asistio" ||
    cita.estadoAsistencia === "asistio"
  ) {
    return "Asistió";
  }

  // 3. Fue marcada explícitamente como no asistió
  if (
    cita.estadoCita === "noAsistio" ||
    cita.estadoAsistencia === "noAsistio"
  ) {
    return "No asistió";
  }

  // 4. El turno ya pasó + 30 minutos
// y no existe consulta registrada
if (
  citaYaPaso(cita )
) {
  return "No asistió";
} 

  // 5. Solo puede seguir Confirmado si el turno todavía no pasó de día
  if (
    cita.estadoCita === "confirmado" ||
    cita.estadoConfirmacion === "confirmado"
  ) {
    return "Confirmado";
  }

  return "Pendiente";
};



const obtenerEstadoCitaClase = (cita) => {
  const estado = obtenerEstadoCitaTexto(cita);

  if (estado === "Asistió") return "estado-asistio";
  if (estado === "No asistió") return "estado-no-asistio";
  if (estado === "Confirmado") return "estado-confirmado";

  return "estado-pendiente";
};

const textoBusquedaNormalizado = normalizarNombreCita(busquedaPaciente);
const dniBusqueda = limpiarDniCita(busquedaPaciente);

const palabrasBusqueda = textoBusquedaNormalizado
  .split(" ")
  .filter(Boolean);

// 1. PRIMERO agrupamos TODAS las citas por paciente
const gruposPacientesBusqueda = Object.values(
  citasDB.reduce((grupos, cita) => {
    const dni = obtenerDniCita(cita);

    const historiaId =
      cita.historiaClinicaId ||
      cita.pacienteId ||
      "";

    // ✅ EL DNI TIENE PRIORIDAD ABSOLUTA
    const clave =
      dni
        ? `dni-${dni}`
        : historiaId
          ? `historia-${historiaId}`
          : `nombre-${normalizarNombreCita(cita.nombre || "")}`;

    if (!grupos[clave]) {
      grupos[clave] = {
        clave,
        dni,
        citas: []
      };
    }

    grupos[clave].citas.push(cita);

    return grupos;
  }, {})
);

// 2. Ordenamos las citas de cada paciente
const gruposPacientesOrdenados = gruposPacientesBusqueda.map((grupo) => {
  const citasOrdenadas = [...grupo.citas].sort(
    (a, b) => obtenerMillisCita(b) - obtenerMillisCita(a)
  );

  // Tomamos el nombre de la cita más reciente
  const nombrePrincipal =
    citasOrdenadas[0]?.nombre || "";

  return {
    ...grupo,
    nombre: nombrePrincipal,
    citas: citasOrdenadas
  };
});

// 3. Recién AHORA filtramos los pacientes
const resultadosBusquedaAgrupados =
  busquedaPaciente.trim() === ""
    ? []
    : gruposPacientesOrdenados
        .filter((grupo) => {
          const coincideDni =
            dniBusqueda &&
            grupo.dni &&
            grupo.dni.includes(dniBusqueda);

          // Busca el texto contra TODOS los nombres históricos
          const coincideNombre = grupo.citas.some((cita) => {
            const nombre = normalizarNombreCita(cita.nombre || "");

            // ✅ No importa el orden:
            // "ESTELA DELGADO" encuentra "DELGADO ESTELA"
            return palabrasBusqueda.every((palabra) =>
              nombre.includes(palabra)
            );
          });

          return coincideDni || coincideNombre;
        })
        .sort((a, b) => {
          return (
            obtenerMillisCita(b.citas[0]) -
            obtenerMillisCita(a.citas[0])
          );
        });


const abrirDetalle = (cita) => {
  setCitaTablaSeleccionadaId(cita?.id || null);
  setCitaSeleccionada(cita);
  setShowDetalle(true);
};

const abrirHistoriaDesdeCita = async (cita) => {
  setCitaTablaSeleccionadaId(cita?.id || null);

  // Abre una pestaña vacía rápido para que el navegador no bloquee el popup
  const ventanaHistoria = window.open("", "_blank");

  try {
    let historiaClinicaId = cita?.historiaClinicaId || cita?.pacienteId || "";

    if (!historiaClinicaId) {
      const pacienteHistoria = buscarPacienteHistoriaPorCita(cita);

      if (pacienteHistoria?.id) {
        historiaClinicaId = pacienteHistoria.id;
      }
    }

    if (!historiaClinicaId) {
      historiaClinicaId = await buscarOCrearHistoriaDesdeCita(cita);
    }

    if (historiaClinicaId) {
      await updateDoc(doc(db, "citas", cita.id), {
        historiaClinicaId,
        pacienteId: historiaClinicaId
      });

      const pacienteHistoria = historiasPacientes.find(
        (p) => p.id === historiaClinicaId
      );

      if (pacienteHistoria) {
        localStorage.setItem(
          `paciente-cache-${pacienteHistoria.id}`,
          JSON.stringify({
            ts: Date.now(),
            paciente: pacienteHistoria
          })
        );
      }

      const url = `/admin/historia/${historiaClinicaId}?citaId=${cita.id}`;

      if (ventanaHistoria) {
        ventanaHistoria.location.href = url;
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }

      return;
    }

    if (ventanaHistoria) ventanaHistoria.close();
    abrirDetalle(cita);
  } catch (error) {
    console.error("No se pudo abrir o crear historia desde cita:", error);

    if (ventanaHistoria) ventanaHistoria.close();
    abrirDetalle(cita);
  }
};

const capitalizarNombre = (texto) => {
  return texto
    ?.toLowerCase()
    .split(" ")
    .map(
      palabra =>
        palabra.charAt(0).toUpperCase() + palabra.slice(1)
    )
    .join(" ");
};

const limpiarTelefono10 = (telefono = "") => {
  let numero = telefono.toString().replace(/\D/g, "");

  if (!numero) return "";

  // 0054...
  if (numero.startsWith("00")) {
    numero = numero.slice(2);
  }

  // +54 9 2942...
  if (numero.startsWith("549") && numero.length >= 13) {
    numero = numero.slice(3);
  }

  // +54 2942...
  if (numero.startsWith("54") && numero.length >= 12) {
    numero = numero.slice(2);
  }

  // 9 + número nacional
  if (numero.startsWith("9") && numero.length === 11) {
    numero = numero.slice(1);
  }

  // 0 + número nacional
  if (numero.startsWith("0") && numero.length === 11) {
    numero = numero.slice(1);
  }

  // Si quedó más largo, toma los últimos 10 dígitos
  if (numero.length > 10) {
    numero = numero.slice(-10);
  }

  return numero;
};

const mostrarMensajeGuardadoCita = (mensaje) => {
  setMensajeCitaGuardada(mensaje);
  setMostrarCitaGuardada(true);

  setTimeout(() => {
    setMostrarCitaGuardada(false);
  }, 1600);
};


const enfocarCitaGuardada = (id, datos) => {
  setDiaSeleccionado(datos.fecha);

  setCitaDestacada({
    id,
    fecha: datos.fecha,
    hora: String(datos.hora || "").slice(0, 5),
    marca: `${id}-${Date.now()}`
  });
};


  // ================= GUARDAR =================
const guardarCita = async (data) => {
  try {
  const tipoCorrecto = data.tipo === "virtual" ? "virtual" : "presencial";

  const cambioFechaOHora =
    citaEditar &&
    (
      data.fecha !== citaEditar.fecha ||
      normalizarHora(data.hora) !== normalizarHora(citaEditar.hora)
    );

  const dataLimpia = {
  ...data,

  nombre: capitalizarNombre(
    data.nombre?.trim() || ""
  ),

  tipo: tipoCorrecto,

  telefono: limpiarTelefono10(
    data.telefono
  ),

  estadoCita: cambioFechaOHora
    ? "pendiente"
    : data.estadoCita ||
      citaEditar?.estadoCita ||
      "pendiente",

  estadoConfirmacion: cambioFechaOHora
    ? "pendiente"
    : data.estadoConfirmacion ||
      citaEditar?.estadoConfirmacion ||
      "pendiente",

  estadoAsistencia: cambioFechaOHora
    ? "pendiente"
    : data.estadoAsistencia ||
      citaEditar?.estadoAsistencia ||
      "pendiente"
};

  // 🔒 Validar horario ocupado usando dataLimpia, NO dataFinal
  const q = query(
    collection(db, "citas"),
    where("fecha", "==", dataLimpia.fecha),
    where("hora", "==", dataLimpia.hora)
  );

  const snap = await getDocs(q);

  const existe = snap.docs.some(
    (d) => d.id !== citaEditar?.id
  );

  if (existe) {
    Swal.fire({
      icon: "warning",
      title: "Horario ocupado",
      text: "Ya existe una cita agendada para esa hora."
    });

    return false;
  }

  // ✅ Recién aquí se crea o vincula la historia clínica
const historiaClinicaId = await buscarOCrearHistoriaDesdeCita({
  ...dataLimpia,
  historiaClinicaId:
    citaEditar?.historiaClinicaId ||
    citaEditar?.pacienteId ||
    dataLimpia.historiaClinicaId ||
    dataLimpia.pacienteId ||
    ""
});

  const dataFinal = {
    ...dataLimpia,
    ...(historiaClinicaId
      ? {
          historiaClinicaId,
          pacienteId: historiaClinicaId
        }
      : {})
  };


if (citaEditar) {
  const idEditada = citaEditar.id;

  await guardarCitaConHorario(idEditada, dataFinal);

  // Reflejar la operación ya confirmada sin esperar al listener de Firebase.
  setCitasDB((actuales) =>
    actuales.map((c) => c.id === idEditada ? { ...c, ...dataFinal } : c)
  );

  setCitaEditar(null);
  setShowModal(false);

  enfocarCitaGuardada(idEditada, dataFinal);
  mostrarMensajeGuardadoCita("Cita actualizada");

  return true;
}

// Crear una cita nueva
const nuevoId = await guardarCitaConHorario(null, dataFinal);

// La escritura terminó: mostrar la tarjeta sin esperar a la próxima emisión del listener.
setCitasDB((actuales) =>
  actuales.some((c) => c.id === nuevoId)
    ? actuales
    : [...actuales, { id: nuevoId, ...dataFinal, createdAt: new Date() }]
);

setShowModal(false);

enfocarCitaGuardada(nuevoId, dataFinal);
mostrarMensajeGuardadoCita("CITA AGENDADA");

return true;


  } catch (error) {
    console.error("Error al guardar cita:", error);

    await Swal.fire({
      icon: "error",
      title: "No se pudo guardar la cita",
      text:
        error?.message ||
        "Ocurrió un error al guardar los datos."
    });

    return false;
  }
};

const fechaFormateada = diaSeleccionado
  ? new Date(`${diaSeleccionado}T00:00:00`).toLocaleDateString(
      "es-ES",
      {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      }
    )
     .replace(/^./, c => c.toUpperCase())
  : "";

const cambiarDia = (direccion) => {
  if (!diaSeleccionado) return;

  const fecha = new Date(`${diaSeleccionado}T00:00:00`);

  fecha.setDate(
    fecha.getDate() + direccion
  );

  const nuevaFecha = fecha
    .toISOString()
    .split("T")[0];

  setDiaSeleccionado(nuevaFecha);
}; 

const bloqueoDelDia = bloqueos.find(
  b => b.fecha === diaSeleccionado && b.activo
);

const notaDelDia = notasAgenda.find(
  n => n.fecha === diaSeleccionado
);

const abrirModalNota = () => {
  setNotaDia(notaDelDia?.texto || "");
  setShowModalNota(true);
};

const guardarNotaDia = async () => {
  if (!diaSeleccionado) return;

  const texto = notaDia.trim();

  const existente = notasAgenda.find(
    n => n.fecha === diaSeleccionado
  );

  setShowModalNota(false);
  setNotaDia("");

  if (existente) {
    if (texto === "") {
      await deleteDoc(doc(db, "notasAgenda", existente.id));
      return;
    }

    await updateDoc(doc(db, "notasAgenda", existente.id), {
      texto,
      updatedAt: new Date()
    });

    return;
  }

  if (texto !== "") {
    await addDoc(collection(db, "notasAgenda"), {
      fecha: diaSeleccionado,
      texto,
      createdAt: new Date()
    });
  }
};

const eliminarNotaDia = async () => {
  const existente = notasAgenda.find(
    n => n.fecha === diaSeleccionado
  );

  setShowModalNota(false);
  setNotaDia("");

  if (existente) {
    await deleteDoc(doc(db, "notasAgenda", existente.id));
  }
};

const formatearFechaComprobante = (fecha) => {
  if (!fecha) return "-";

  return new Date(`${fecha}T00:00:00`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const obtenerLugarCita = (cita) => {
  if (cita.tipo === "virtual") {
    return "Consulta por videollamada";
  }

  return "San Martín 1355, Consultorios Externos de la Clínica San Agustín - Neuquén Capital";
};

const obtenerValorConsultaCita = (cita) => {
  const tipo = cita?.tipo?.toLowerCase()?.trim();

  if (tipo === "virtual") {
    return "$30.000";
  }

  return "$60.000";
};

const obtenerTextoTipoConsulta = (cita) => {
  const tipo = cita?.tipo?.toLowerCase()?.trim();

  if (tipo === "virtual") {
    return "Consulta virtual";
  }

  return "Efectivo / Transferencia" ;
};

const descargarComprobanteImagen = async (cita) => {

  if (descargandoComprobante) return;


  const esMovil =
    /Android|iPhone|iPad|iPod/i.test(
      navigator.userAgent
    );


  /* ==========================================
     TEXTO LIMPIO
     SIN EMOJIS PARA EVITAR LOS �
  ========================================== */

const textoWhatsapp =
  `Hola ${capitalizarNombre(cita.nombre || "")}, te enviamos la información de tu cita con el Dr. Tony Vélez (Reumatólogo).\n\n` +

  `- *Fecha:* ${formatearFechaComprobante(cita.fecha)}\n` +

  `- *Hora:* ${cita.hora} hs\n` +

  `- *Lugar:* ${obtenerLugarCita(cita)}\n\n` +

  `Muchas gracias por agendar con Dr. Reuma. Cualquier consulta, no dudes en comunicarte con nosotros.`;
  /* ==========================================
     PARA PC PREPARAMOS WHATSAPP
  ========================================== */

  let ventanaWhatsapp = null;
  let urlWhatsapp = "";


  if (
    !esMovil &&
    cita?.telefono
  ) {

    const numero =
      normalizarTelefonoWhatsapp(
        cita.telefono,
        true
      );


    if (numero) {

      const mensaje = encodeURIComponent(
  textoWhatsapp
);


      urlWhatsapp =
        `https://web.whatsapp.com/send?phone=${numero}&text=${mensaje}`;


      ventanaWhatsapp =
        window.open(
          "about:blank",
          "_blank"
        );

    }

  }


  try {

    /* ==========================================
       MOSTRAR COMPROBANTE EN DOM
    ========================================== */

    flushSync(() => {

      setDescargandoComprobante(true);

      setCitaParaDescargar(cita);

    });


    const elemento =
      comprobanteRef.current;


    if (!elemento) {

      throw new Error(
        "No se encontró el comprobante."
      );

    }


    /* ==========================================
       GENERAR JPG
    ========================================== */

    const canvas =
      await html2canvas(
        elemento,
        {
          scale: 1.5,

          useCORS: true,

          backgroundColor:
            "#ffffff",

          logging: false
        }
      );


    const blob =
      await new Promise(
        (resolve) => {

          canvas.toBlob(
            resolve,
            "image/jpeg",
            0.9
          );

        }
      );


    if (!blob) {

      throw new Error(
        "No se pudo crear la imagen."
      );

    }


    /* ==========================================
       NOMBRE DEL ARCHIVO
    ========================================== */

    const nombreSeguro =
      (
        cita.nombre ||
        "paciente"
      )
        .normalize("NFD")
        .replace(
          /[\u0300-\u036f]/g,
          ""
        )
        .replace(
          /\s+/g,
          "-"
        )
        .replace(
          /[^\w-]/g,
          ""
        );


    const fechaSegura =
      (
        cita.fecha ||
        ""
      )
        .replace(
          /[^\w-]/g,
          ""
        );


    const horaSegura =
      (
        cita.hora ||
        ""
      )
        .replace(
          /:/g,
          "-"
        );


    const nombreArchivo =
      `cita-${nombreSeguro}-${fechaSegura}-${horaSegura}.jpg`;


    /* ==========================================
       CREAR ARCHIVO
    ========================================== */

    const archivo =
      new File(
        [blob],
        nombreArchivo,
        {
          type: "image/jpeg",
          lastModified: Date.now()
        }
      );


    /* =====================================================
       CELULAR
       COMPARTIR FOTO + TEXTO
    ===================================================== */
if (esMovil) {

  const numero =
    normalizarTelefonoWhatsapp(
      cita.telefono,
      true
    );


  const mensajeWhatsapp =
    encodeURIComponent(
      textoWhatsapp
    );


  const urlWhatsapp =
    `https://wa.me/${numero}?text=${mensajeWhatsapp}`;


  /* ==========================================
     1. COMPARTIR / GUARDAR EL JPG
  ========================================== */

  if (
    navigator.share &&
    navigator.canShare?.({
      files: [archivo]
    })
  ) {

    try {

      await navigator.share({
        files: [archivo],
        title: "Comprobante de cita - Dr. Reuma"
      });

    } catch (error) {

      /*
       * Si cancelas el menú compartir
       * igualmente abrimos el WhatsApp.
       */

      if (
        error?.name !== "AbortError"
      ) {

        console.error(
          "Error compartiendo comprobante:",
          error
        );

      }

    }

  }


  /* ==========================================
     2. ABRIR EL WHATSAPP DEL PACIENTE
     NO HAY QUE BUSCAR EL CONTACTO
  ========================================== */

  window.location.href =
    urlWhatsapp;


  return;
}

    /* =====================================================
       COMPUTADORA
       DEJAMOS EL FLUJO QUE YA FUNCIONA
    ===================================================== */

    const urlImagen =
      URL.createObjectURL(blob);


    const link =
      document.createElement("a");


    link.href =
      urlImagen;


    link.download =
      nombreArchivo;


    link.style.display =
      "none";


    document.body.appendChild(
      link
    );


    link.click();


    document.body.removeChild(
      link
    );


    setTimeout(() => {

      URL.revokeObjectURL(
        urlImagen
      );

    }, 2000);


    /* ==========================================
       ABRIR WHATSAPP EN PC
    ========================================== */

    if (
      ventanaWhatsapp &&
      urlWhatsapp
    ) {

      ventanaWhatsapp.location.href =
        urlWhatsapp;

    } else if (
      urlWhatsapp
    ) {

      window.open(
        urlWhatsapp,
        "_blank"
      );

    }


  } catch (error) {

    console.error(
      "Error generando comprobante:",
      error
    );


    if (
      ventanaWhatsapp &&
      !ventanaWhatsapp.closed
    ) {

      ventanaWhatsapp.close();

    }


    Swal.fire({
      icon: "error",
      title: "No se pudo generar",
      text: "No se pudo crear el comprobante."
    });


  } finally {

    setCitaParaDescargar(
      null
    );


    setDescargandoComprobante(
      false
    );

  }

};


const compartirComprobante = async () => {
  if (!previewComprobanteFile) return;

  try {
    if (
      navigator.canShare &&
      navigator.canShare({ files: [previewComprobanteFile] })
    ) {
      await navigator.share({
        files: [previewComprobanteFile],
        title: "Comprobante de cita - Dr. Reuma",
        text: "Te envío el comprobante de tu cita.",
      });

      return;
    }

    descargarPreviewComprobante();
  } catch (error) {
    console.error("No se pudo compartir:", error);
  }
};

const descargarPreviewComprobante = async () => {
  if (!previewComprobanteFile) return;

  const nombreArchivo = previewComprobanteFile.name
    .replace(/:/g, "-")
    .replace(/[^\w.\-]/g, "");

  try {
    // Mejor opción para PC / Chrome / Edge
    if (window.showSaveFilePicker) {
      const handle = await window.showSaveFilePicker({
        suggestedName: nombreArchivo,
        types: [
          {
            description: "Imagen PJP",
            accept: {
              "image/jpeg": [".jpg", ".jpeg"],
            },
          },
        ],
      });

      const writable = await handle.createWritable();
      await writable.write(previewComprobanteFile);
      await writable.close();

      return;
    }

    // Fallback para navegador común
    const url = URL.createObjectURL(previewComprobanteFile);

    const link = document.createElement("a");
    link.href = url;
    link.download = nombreArchivo;
    link.style.display = "none";

    document.body.appendChild(link);
    link.click();

    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 300);
  } catch (error) {
    if (error?.name === "AbortError") return;

    console.error("No se pudo descargar el comprobante:", error);
  }
};

const cerrarPreviewComprobante = () => {
  if (previewComprobanteUrl) {
    URL.revokeObjectURL(previewComprobanteUrl);
  }

  setPreviewComprobanteUrl(null);
  setPreviewComprobanteFile(null);
  setCitaComprobanteActual(null);
};

const normalizarTelefonoWhatsapp = (telefono = "", usarNueve = true) => {
  const numero10 = limpiarTelefono10(telefono);

  if (!numero10) return "";

  return usarNueve ? `549${numero10}` : `54${numero10}`;
};

const abrirWhatsappBusinessPaciente = (usarNueve = true) => {
  if (!citaComprobanteActual?.telefono) {
    alert("Esta cita no tiene teléfono registrado.");
    return;
  }

  const numero = normalizarTelefonoWhatsapp(
    citaComprobanteActual.telefono,
    usarNueve
  );

  console.log("TELÉFONO ORIGINAL:", citaComprobanteActual.telefono);
  console.log("TELÉFONO WHATSAPP:", numero);

  const mensaje = encodeURIComponent(
    `Hola ${capitalizarNombre(citaComprobanteActual.nombre || "")}, te enviamos el comprobante de tu cita con Dr. Reuma. Te esperamos.\n\n` +
    `- Fecha: ${formatearFechaComprobante(citaComprobanteActual.fecha)}\n` +
    `- Hora: ${citaComprobanteActual.hora} hs\n` +
    `- Lugar: ${obtenerLugarCita(citaComprobanteActual)}`
    `Muchas gracias por agendar con el DR.REUMA, cualquier consulta no dudes en comunicarte con nosotros.`
  );

  const urlWeb = `https://wa.me/${numero}?text=${mensaje}`;
  const esAndroid = /Android/i.test(navigator.userAgent);

  if (esAndroid) {
    window.location.href =
      `intent://send?phone=${numero}&text=${mensaje}` +
      `#Intent;scheme=whatsapp;package=com.whatsapp.w4b;` +
      `S.browser_fallback_url=${encodeURIComponent(urlWeb)};end`;

    return;
  }

  window.open(urlWeb, "_blank");
};

const abrirWhatsappSoloPaciente = (cita) => {
  if (!cita?.telefono) {
    Swal.fire({
      icon: "warning",
      title: "Sin teléfono",
      text: "Este paciente no tiene un teléfono registrado."
    });
    return;
  }

  const numero = normalizarTelefonoWhatsapp(cita.telefono, true);

  if (!numero) return;

  window.open(`https://wa.me/${numero}`, "_blank");
};

const abrirWhatsappCita = (cita, usarNueve = true, tipoMensaje = "recordatorio") => {
  if (!cita?.telefono) {
    alert("Esta cita no tiene teléfono registrado.");
    return;
  }

  const numero = normalizarTelefonoWhatsapp(cita.telefono, usarNueve);

  console.log("TELÉFONO ORIGINAL:", cita.telefono);
  console.log("TELÉFONO WHATSAPP:", numero);

  let texto = "";

  if (tipoMensaje === "recordatorio") {
  texto =
    `RECORDATORIO DE CITA  \n\n` +
    `Hola ${capitalizarNombre(cita.nombre || "")}, te recordamos tu cita con el Dr. Tony Vélez (Reumatólogo).\n\n` +
    `Por favor, responde a este mensaje si confirmas tu asistencia o si necesitas reprogramar.\n\n` +
    `- Fecha: ${formatearFechaComprobante(cita.fecha)}\n` +
    `- Hora: ${cita.hora} hs\n` +
    `- Lugar: ${obtenerLugarCita(cita)}\n\n` +
    `En caso de no CONFIRMAR tu asistencia, tu turno puede quedar CANCELADO.\n\n` +
    `Te esperamos.\n\n` +
    `Dr. Reuma`;
}

  if (tipoMensaje === "comprobante") {
    texto =
      `- Hola ${capitalizarNombre(cita.nombre || "")}, te enviamos el comprobante de tu cita con Dr. Reuma. Te esperamos.\n\n` +
      `- Fecha: ${formatearFechaComprobante(cita.fecha)}\n` +
      `- Hora: ${cita.hora} hs\n` +
      `- Lugar: ${obtenerLugarCita(cita)}`+
      `Gracias por agendar con el DR.REUMA, cualquier consulta no dudes en comunicarte con nosotros.`;
  }

  const mensaje = encodeURIComponent(texto);
  const urlWeb = `https://wa.me/${numero}?text=${mensaje}`;
  const esAndroid = /Android/i.test(navigator.userAgent);

  if (esAndroid) {
    window.location.href =
      `intent://send?phone=${numero}&text=${mensaje}` +
      `#Intent;scheme=whatsapp;package=com.whatsapp.w4b;` +
      `S.browser_fallback_url=${encodeURIComponent(urlWeb)};end`;

    return;
  }

  window.open(urlWeb, "_blank");
};

const toggleBloqueoHora = async (hora) => {
  if (!diaSeleccionado || !hora) return;

  const bloqueoActivo = bloqueosHora.find(
    b =>
      b.fecha === diaSeleccionado &&
      normalizarHora(b.hora) === normalizarHora(hora) &&
      b.activo
  );

  await cambiarAgendaPublica(async (tx, cfg) => {
    const clave = claveHorarioPublico(diaSeleccionado, hora);
    if (bloqueoActivo) {
      const mismos = await getDocsFromServer(query(collection(db, "bloqueosHora"), where("fecha", "==", diaSeleccionado)));
      tx.update(doc(db, "bloqueosHora", bloqueoActivo.id), {activo: false, updatedAt: new Date()});
      if (!mismos.docs.some(d => d.id !== bloqueoActivo.id && d.data().activo && claveHorarioPublico(d.data().fecha, d.data().hora) === clave)) delete cfg.horasBloqueadas[clave];
    } else {
      tx.set(doc(collection(db, "bloqueosHora")), {fecha: diaSeleccionado, hora: normalizarHora(hora), activo: true, createdAt: new Date()});
      cfg.horasBloqueadas[clave] = true;
    }
  });
};

const cambiarConfirmacionCita = async (cita) => {
  if (!cita?.id) return;

  const nuevoEstado =
    cita.estadoConfirmacion === "confirmado" ? "pendiente" : "confirmado";

  await updateDoc(doc(db, "citas", cita.id), {
    estadoConfirmacion: nuevoEstado
  });
};

const cambiarAsistenciaCita = async (cita, estadoAsistencia) => {
  if (!cita?.id) return;

  await updateDoc(doc(db, "citas", cita.id), {
    estadoAsistencia
  });
};

const fechaHoyAgendaTexto = new Date()
  .toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  })
  .replace(",", "")
  .replace(/^./, (letra) => letra.toUpperCase());

  const fechaHoyAgendaCorta = new Date()
  .toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit"
  })
  .replace(/\//g, "-");


const obtenerClaseVez = (textoVez = "") => {
  const texto = String(textoVez).toLowerCase();

  if (texto.includes("primera")) return "vez-badge vez-primera";
  if (texto.includes("segunda")) return "vez-badge vez-segunda";
  return "vez-badge vez-tercera-mas";
};


return (

    <div className="container pt-2 pb-4">


      {mostrarCitaGuardada && (
  <div className="cita-save-overlay">
    <div className="cita-save-card">

      <div className="cita-save-icon">
        <FaCheckCircle />
      </div>

      <h4>{mensajeCitaGuardada}</h4>
    </div>
  </div>
)}

{mostrarConfirmacionEstado && (
  <div className="cita-save-overlay">
    <div className="cita-save-card">

      <div className="cita-save-icon">
        <FaCheckCircle />
      </div>

      <h4>{mensajeConfirmacionEstado}</h4>
    </div>
  </div>
)}

      {descargandoComprobante && (
  <div className="comprobante-loading-overlay">
    <div className="comprobante-loading-card">

      <div className="comprobante-loading-icon">
        <FaDownload />
      </div>

      <h4>Generando comprobante</h4>

      <p>
        Preparando la imagen de la cita...
      </p>

      <div className="comprobante-loading-bar">
        <span />
      </div>

    </div>
  </div>
)}

{/* HEADER */}
<div className="citas-header-top citas-agenda-hero citas-agenda-hero-contadores">

  <div className="citas-header-main">
    <div className="citas-header-badge">
      <FaCalendarAlt />
      <span>Panel de turnos</span>
    </div>

    <div className="citas-titulo-fecha">

  <h3 className="admin-agenda-titulo">
    AGENDA DE TURNOS
  </h3>

  <div className="admin-agenda-fecha">
    {fechaHoyAgendaTexto}
  </div>

</div>
  </div>

  {/* Contadores de turnos del mes que se muestra en el calendario */}
  <div className="agenda-resumen-mes" aria-label={`Turnos de ${nombreMesCalendario}`}>
    <div className="agenda-resumen-mes-titulo">
      {nombreMesCalendario} · {resumenMensual.presenciales + resumenMensual.virtuales} turnos
    </div>
    <div className="agenda-resumen-mes-tarjetas">
      <div className="agenda-resumen-mes-card presencial" title="Citas presenciales del mes">
        <FaStethoscope aria-hidden="true" />
        <strong>{resumenMensual.presenciales}</strong>
        <span>Presencial</span>
      </div>
      <div className="agenda-resumen-mes-card virtual" title="Citas virtuales del mes">
        <FaVideo aria-hidden="true" />
        <strong>{resumenMensual.virtuales}</strong>
        <span>Virtual</span>
      </div>
    </div>
  </div>
</div>


      
{/* BUSCADOR DE CITAS */}
<div className="buscador-citas-card">
  <div className="buscador-citas-input-wrap">
    <FaSearch className="buscador-citas-icon" />

    <input
      type="text"
      className="citas-buscador-unificado"
      placeholder="Buscar cita por nombre o DNI..."
      value={busquedaPaciente}
      onChange={(e) => setBusquedaPaciente(e.target.value)}
    />

    {busquedaPaciente && (
      <button
        type="button"
        className="buscador-citas-clear"
        onClick={() => setBusquedaPaciente("")}
      >
        ×
      </button>
    )}
  </div>

{busquedaPaciente.trim() !== "" && (
  <div className="buscador-citas-resultados">

    {resultadosBusquedaAgrupados.length === 0 ? (
      <div className="buscador-citas-vacio">
        No se encontraron pacientes
      </div>
    ) : (
      resultadosBusquedaAgrupados.slice(0, 8).map((grupo) => {

        const citaReferencia =
          grupo.citas.find((c) => c.telefono) ||
          grupo.citas[0];

        return (
          <div
            key={grupo.clave}
            className="buscador-paciente-grupo"
          >

            {/* CABECERA DEL PACIENTE */}
            <div className="buscador-paciente-header">

              <div className="buscador-paciente-identidad">
                <strong>
                  {capitalizarNombre(grupo.nombre)}
                </strong>

                <span>
                  DNI: {grupo.dni || "Sin DNI"}
                </span>

                <small>
                  {grupo.citas.length}{" "}
                  {grupo.citas.length === 1 ? "cita registrada" : "citas registradas"}
                </small>
              </div>

              <div className="buscador-paciente-acciones">

                {/* WHATSAPP SIN RECORDATORIO */}
                <button
                  type="button"
                  className="buscador-accion buscador-accion-whatsapp"
                  onClick={() =>
                    abrirWhatsappSoloPaciente(citaReferencia)
                  }
                  title="Abrir WhatsApp"
                >
                  <FaWhatsapp />
                </button>

                {/* HISTORIA CLÍNICA */}
                <button
                  type="button"
                  className="buscador-accion buscador-accion-historia"
                  onClick={() =>
                    abrirHistoriaDesdeCita(grupo.citas[0])
                  }
                  title="Abrir historia clínica"
                >
                  <FaFolderOpen />
                </button>

              </div>
            </div>

            {/* TODAS LAS CITAS DEL PACIENTE */}
            <div className="buscador-paciente-citas">

              {grupo.citas.map((c) => (
                <div
                  key={c.id}
                  className="buscador-paciente-cita-fila"
                >

                  <div className="buscador-paciente-cita-info">

                    <span className="buscador-paciente-fecha">
                    {formatearFechaCita(c.fecha)}
                    </span>

                    <span>
                      {c.hora} hs
                    </span>

                    <span>
                      {c.tipo === "virtual"
                        ? "Virtual"
                        : "Presencial"}
                    </span>

                    <span
                      className={`buscador-citas-estado-mini ${obtenerEstadoCitaClase(c)}`}
                    >
                      {obtenerEstadoCitaTexto(c)}
                    </span>

                  </div>

                  {/* DETALLE DE ESA CITA */}
                  <button
                    type="button"
                    className="buscador-accion buscador-accion-detalle"
                    onClick={() => abrirDetalle(c)}
                    title="Ver detalle de esta cita"
                  >
                    <FaEye />
                  </button>

                </div>
              ))}

            </div>

          </div>
        );
      })
    )}

  </div>
)}

</div>

{/* CALENDARIO (SIN SCROLL FORZADO) */}
      <div className="card p-3">
        <FullCalendar
  ref={calendarRef}
  plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
  locale={esLocale}
  showNonCurrentDates={false}
  fixedWeekCount={false}
  initialView="dayGridMonth"
  datesSet={({ view }) => {
    const inicio = view.currentStart;
    const mes = `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, "0")}`;
    setMesCalendario(actual => actual === mes ? actual : mes);
  }}
  events={eventos}
  height="auto"
  hiddenDays={[0]}


dayCellClassNames={(arg) => {
  const fecha = arg.date.toISOString().split("T")[0];

  const clases = [];

  if (diaEstaBloqueado(fecha)) {
    clases.push("dia-bloqueado");
  }

  const tieneNota = notasAgenda.some(
    n => n.fecha === fecha && n.texto?.trim()
  );

  if (tieneNota) {
    clases.push("dia-con-nota");
  }

  return clases;
}}


dayCellContent={(arg) => {
  const fecha = fechaISODesdeDate(arg.date);
  const configViernes = getConfiguracionViernes(fecha);
  const bloqueado = diaEstaBloqueado(fecha);

  return (
    <div className="dia-celda-custom">

      <span className="dia-numero">
        {arg.date.getDate()}
      </span>

      {configViernes?.turno && (
        <span
          className={`turno-viernes-label ${
            configViernes.turno === "mañana"
              ? "turno-manana"
              : "turno-tarde"
          }`}
        >
          {configViernes.turno === "mañana"
            ? "MAÑANA"
            : "TARDE"}
        </span>
      )}

      {["presencial", "virtual"].includes(modalidadesDiaAdmin[fecha]) && (
        <span className={`modalidad-dia-calendario ${modalidadesDiaAdmin[fecha]}`}>
          {modalidadesDiaAdmin[fecha] === "virtual" ? "VIRTUAL" : "PRESENCIAL"}
        </span>
      )}

      {bloqueado && (
      <span className="candado-centro">
        <span className="candado-circulo">
          <FaLock className="candado-bloqueo" />
        </span>
      </span>
    )}

    </div>
  );
}}

  headerToolbar={{
    left: "title",
    right: "prev,next"
  }}
  eventTimeFormat={{
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }}

  dateClick={(info) => {
  setDiaSeleccionado(info.dateStr);

  setTimeout(() => {
    detalleDiaRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, 50);
}}

eventContent={(arg) => {

  const datos =
    arg.event.extendedProps || {};


  /* =========================
     HORARIO BLOQUEADO
  ========================= */

  if (
    datos.tipoEvento ===
    "bloqueoHora"
  ) {

    return (

      <div className="evento-calendario-custom">

        <div className="evento-calendario-linea">

          <strong className="evento-calendario-hora">
            {arg.timeText}
          </strong>

        </div>


        <div className="evento-calendario-nombre">
          {arg.event.title}
        </div>

      </div>

    );

  }


  /* =========================
     ESTADO DE LA CITA
  ========================= */
  const estado = datos.estadoVisual || "Pendiente";

  const claseEstado =
    estado === "Asistió"
      ? "evento-estado-asistio"
      : estado === "Confirmado"
      ? "evento-estado-confirmado"
      : estado === "No asistió"
      ? "evento-estado-no-asistio"
      : "evento-estado-pendiente";

const IconoEstado =
  estado === "Asistió"
    ? FaCheck
    : estado === "Confirmado"
    ? FaCalendarCheck
    : estado === "No asistió"
    ? FaUserTimes
    : FaHourglassHalf;

  return (
    <div className="evento-calendario-custom evento-calendario-iconos">

      <div className="evento-calendario-linea">
        <strong className="evento-calendario-hora">
          {arg.timeText}
        </strong>
      </div>

      <span
        className={`evento-estado-icono ${claseEstado}`}
        title={estado}
        aria-label={estado}
      >
        <IconoEstado />
      </span>

      <div className="evento-calendario-nombre">
        {arg.event.title}
      </div>

    </div>
  );

}}



eventClick={(info) => {
  const fechaEvento = info.event.startStr.split("T")[0];
  const datosEvento = info.event.extendedProps || "";

  setDiaSeleccionado(fechaEvento);

  if (datosEvento?.tipoEvento === "bloqueoHora") {
    setTimeout(() => {
      detalleDiaRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);

    return;
  }

  const cita = {
    id: info.event.id,
    ...datosEvento
  };

  abrirHistoriaDesdeCita(cita);
}}

/>
      </div>

{/* BLOQUE DÍA SELECCIONADO */}
{diaSeleccionado && (
<div
            ref={detalleDiaRef}
            className="card mt-3 p-3"
          >
<div className="agenda-header">

  <h5 className="fw-bold celeste">
    <FaCalendarAlt className="me-2" />
    {fechaFormateada}
  </h5>

  <div className="agenda-flechas">
    <button
      className="agenda-dia-flecha"
      onClick={() => cambiarDia(-1)}
    >
      <FaChevronLeft />
    </button>

    <button
      className="agenda-dia-flecha"
      onClick={() => cambiarDia(1)}
    >
      <FaChevronRight />
    </button>
  </div>
</div>

{/* Modalidad administrativa del día: no cambia citas guardadas ni la web pública. */}
<div className="agenda-modalidad-dia-box">
  <label className="agenda-modalidad-dia-label" htmlFor="agenda-modalidad-dia-select">
    <FaVideo aria-hidden="true" /> Modalidad para nuevas citas de este día
  </label>
  <select
    id="agenda-modalidad-dia-select"
    className="agenda-modalidad-dia-select"
    value={modalidadesDiaAdmin[diaSeleccionado] || "automatico"}
    onChange={(e) => guardarModalidadDiaAdmin(e.target.value)}
    disabled={guardandoModalidadDia}
  >
    <option value="automatico">Automática (sábado virtual / otros presencial)</option>
    <option value="presencial">Presencial</option>
    <option value="virtual">Virtual</option>
  </select>
  <small>
    Por defecto: <strong>{obtenerTipoCitaPorFecha(diaSeleccionado) === "virtual" ? "Virtual" : "Presencial"}</strong>.
    Al cambiarla, también se actualizan los horarios públicos. Las citas ya guardadas no se modifican.
  </small>
</div>

<div className="mb-3">

  <div className="d-flex gap-2 align-items-center flex-wrap">

    <button
      className={`btn btn-agenda-icono ${
        diaEstaBloqueado(diaSeleccionado)
          ? "btn-danger"
          : "btn-outline-secondary"
      }`}
      onClick={toggleBloqueoDia}
      title={
        diaEstaBloqueado(diaSeleccionado)
          ? "Desbloquear día"
          : "Bloquear día"
      }
    >
      {diaEstaBloqueado(diaSeleccionado) ? <FaEyeSlash /> : <FaEye />}
    </button>

    <button
      className={`btn btn-agenda-icono ${
        notaDelDia ? "btn-warning" : "btn-outline-warning"
      }`}
      onClick={abrirModalNota}
      title={notaDelDia ? "Ver nota del día" : "Agregar nota"}
    >
      <FaStickyNote />
    </button>

    {diaSeleccionado &&
      new Date(`${diaSeleccionado}T00:00:00`).getDay() === 5 && (
        <div className="d-flex gap-2">

          <button
            className={`btn btn-agenda-icono ${
              getConfiguracionViernes(diaSeleccionado)?.turno === "mañana"
                ? "btn-warning"
                : "btn-outline-warning"
            }`}
            onClick={() => cambiarTurnoViernes("mañana")}
            title="Consultorio de mañana"
          >
            <FaSun />
          </button>

          <button
            className={`btn btn-agenda-icono ${
              getConfiguracionViernes(diaSeleccionado)?.turno === "tarde"
                ? "btn-tarde"
                : "btn-outline-tarde"
            }`}
            onClick={() => cambiarTurnoViernes("tarde")}
            title="Consultorio de tarde"
          >
            <FaCloudSun />
          </button>

        </div>
      )}

  </div>

  {notaDelDia?.texto && (
    <div className="alert alert-warning py-2 px-3 mt-2 mb-0 nota-dia-alert">
      <strong className="d-block">📝 NOTA DEL DÍA:</strong>
      <span className="d-block">{notaDelDia.texto}</span>
    </div>
  )}

</div>

{agendaDelDia.length === 0 ? (
  <p>No hay pacientes ni horarios bloqueados</p>
) : (
  agendaDelDia.map((item) => {

    if (item.tipo === "bloqueoHora") {
      return (
        <div
          key={`bloqueo-${item.data.id}`}
          className="btn-pacientecita cita-hora-bloqueada-listado"
        >
          <div className="d-flex justify-content-between align-items-center">

            <div className="paciente-cita-info">

              <div className="hora-linea-cita">
                <span className="estado-cita-dot estado-bloqueado" />

                <div className="hora-paciente">
                  {item.hora}
                </div>
              </div>

              <div className="nombre-paciente-dia">
                Hora bloqueada
              </div>

            </div>

            <button
              type="button"
              className="btn-bloquear-hora activo"
              title="Desbloquear hora"
              onClick={(e) => {
                e.stopPropagation();
                toggleBloqueoHora(item.hora);
              }}
            >
              <FaLock />
            </button>

          </div>
        </div>
      );
    }

    
const c = item.data;
const estado = obtenerEstadoCitaTexto(c);
const numeroVez = obtenerNumeroCitaPaciente(c);

const IconoEstadoDia =
  estado === "Asistió"
    ? FaCheck
    : estado === "Confirmado"
    ? FaCalendarCheck
    : estado === "No asistió"
    ? FaUserTimes
    : FaHourglassHalf;


return (
  <div
    key={c.id}
    id={`agenda-cita-${c.id}`}
    className={`btn-pacientecita agenda-dia-cita agenda-card-historia ${
      c.tipo === "virtual"
        ? "agenda-cita-virtual"
        : "agenda-cita-presencial"
    } ${
      citaDestacada?.id === c.id
        ? "agenda-cita-reciente"
        : ""
    }`}
    onClick={() => {
      setCitaSeleccionada(c);
      setShowDetalle(true);
    }}
  >

    <div className="agenda-dia-cita-superior">
      <div className="agenda-dia-cita-identidad">
        
<div className="agenda-dia-cita-hora">

  {/* PUNTO BLANCO ANIMADO */}
  <span
    className={`agenda-dia-cita-punto-vivo ${
      c.tipo === "virtual" ? "virtual" : "presencial"
    }`}
    title={
      c.tipo === "virtual"
        ? "Consulta virtual"
        : "Consulta presencial"
    }
  />

  {/* HORA BLANCA */}
  <strong>{c.hora}</strong>

  {/* UN SOLO ÍCONO DE ESTADO */}
  <span
    className={`agenda-dia-cita-estado agenda-dia-estado-circular ${obtenerEstadoCitaClase(c)}`}
    title={estado}
    aria-label={estado}
  >
    <IconoEstadoDia />
  </span>

</div>


        
        <strong className="agenda-dia-cita-nombre">
          {String(c.nombre || "").toLocaleUpperCase("es-AR")}
        </strong>

      </div>

      <div className="agenda-dia-cita-acciones">

  {/* ABRIR HISTORIA CLÍNICA */}
  <button
    type="button"
    className="btn-accion-cita btn-historia-cita"
    title="Abrir historia clínica"
    aria-label="Abrir historia clínica"
    onClick={(e) => {
      e.stopPropagation();
      abrirHistoriaDesdeCita(c);
    }}
  >
    <FaFolderOpen />
  </button>

  {/* DESCARGAR COMPROBANTE - LÓGICA ORIGINAL */}
  <button
    type="button"
    className="btn-accion-cita btn-comprobante-cita"
    title="Descargar comprobante"
    aria-label="Descargar comprobante"
    disabled={descargandoComprobante}
    onClick={(e) => {
      e.stopPropagation();
      descargarComprobanteImagen(c);
    }}
  >
    <FaPaperPlane />
  </button>

</div> 
    </div>

    <div className="agenda-dia-cita-etiquetas">
      <span
  className={`agenda-dia-cita-vez ${
    numeroVez === 1
      ? "vez-primera"
      : numeroVez === 2
      ? "vez-segunda"
      : "vez-tercera-mas"
  }`}
>
  {textoNumeroCitaPaciente(numeroVez)}
</span>

    </div>

    <div className="agenda-dia-cita-motivo">
      <FaStethoscope />
      <span>
        <strong>Motivo: </strong>
        {c.motivoConsulta?.trim() || "Sin motivo registrado"}
      </span>
    </div>
  </div>
);


    return (
      <div
        key={c.id}
        className="btn-pacientecita"
        onClick={() => {
          setCitaSeleccionada(c);
          setShowDetalle(true);
        }}
      >

        <div className="d-flex justify-content-between align-items-center">

          <div className="paciente-cita-info">

            <div className="hora-linea-cita">
              <span
                className={`estado-cita-dot ${
                  c.tipo === "presencial" ? "estado-presencial" : "estado-virtual"
                }`}
                title={c.tipo === "presencial" ? "Consulta presencial" : "Consulta virtual"}
              />

              <div className="hora-estado-dia">
  <span className="hora-listado-dia">
    {c.hora}
  </span>

  <span className={`estado-listado-dia ${obtenerEstadoCitaClase(c)}`}>
    {obtenerEstadoCitaTexto(c) === "Confirmado"
      ? "CONFIRMADA"
      : obtenerEstadoCitaTexto(c).toUpperCase()}
  </span>
</div>
            </div>

            <div className="nombre-paciente-dia">
              {capitalizarNombre(c.nombre)} 
              
            </div>

          </div>

          <button
            type="button"
            className="btn-comprobante-cita"
            title="Descargar comprobante"
            disabled={descargandoComprobante}
            onClick={(e) => {
              e.stopPropagation();
              descargarComprobanteImagen(c);
            }}
          >
            <FaDownload />
          </button>

        </div>
      </div>
    );
  })
)}

          <hr />

          <div className="agenda-dia-horarios-header">
            <h5>
            <FaClock className="me-3 text-white" />
            <span className="fw-bold text-white">
              Horarios disponibles
            </span>
            </h5>
          </div>

          <div className="d-flex flex-wrap gap-2">

{diaEstaBloqueado(diaSeleccionado) ? (
  <div className="alert alert-danger w-100 text-center mb-0">
    🔒 Agenda bloqueada
    <br />
    <strong>Motivo:</strong> {bloqueoDelDia?.motivo}
  </div>
) : (
horariosDisponibles.map(h => {
  const bloqueada = horaEstaBloqueada(diaSeleccionado, h);

  return (
    <div key={h} className="horario-admin-slot">

      <button
        type="button"
        className={`btn btn-horario ${bloqueada ? "hora-bloqueada" : ""}`}
        disabled={bloqueada}
        title={bloqueada ? "Hora bloqueada" : "Agendar cita"}
        onClick={() => {
          if (bloqueada) return;

          setCitaEditar(null);
          setFechaSeleccionada(diaSeleccionado);
          setHoraPreseleccionada(h);
          setShowModal(true);
        }}
      >
        <FaClock className="me-1" />
        {h}
      </button>

      <button
        type="button"
        className={`btn-bloquear-hora ${bloqueada ? "activo" : ""}`}
        title={bloqueada ? "Desbloquear hora" : "Bloquear hora"}
        onClick={() => toggleBloqueoHora(h)}
      >
        <FaLock />
      </button>

    </div>
  );
})
)}

</div>

        </div>
      )}

{/* MODAL cita y modal detalle*/}
<ModalCita
  show={showModal}
  onHide={() => {
    setShowModal(false);
    setCitaEditar(null);
  }}
  onGuardar={guardarCita}
  citaEditar={citaEditar}
  fechaSeleccionada={citaEditar ? citaEditar.fecha : (diaSeleccionado || fechaSeleccionada)}
  horariosDisponibles={horariosDisponibles}
  horaPreseleccionada={horaPreseleccionada}
  tipoPreseleccionado={obtenerTipoCitaPorFecha(citaEditar ? citaEditar.fecha : (diaSeleccionado || fechaSeleccionada))}
  modalidadesPorFecha={modalidadesDiaAdmin}
  citasPrevias={citasDB}
  obtenerHorariosDisponibles={obtenerHorariosDisponibles}
/>
<ModalDetalle
  show={showDetalle}
  onHide={() => setShowDetalle(false)}
  cita={citaSeleccionada}
    estadoTexto={
    citaSeleccionada ? obtenerEstadoCitaTexto(citaSeleccionada) : ""
  }
  estadoClase={
    citaSeleccionada ? obtenerEstadoCitaClase(citaSeleccionada) : ""
  }
  textoVez={
    citaSeleccionada
      ? textoNumeroCitaPaciente(obtenerNumeroCitaPaciente(citaSeleccionada))
      : ""
  }
  claseVez={
    citaSeleccionada
      ? obtenerClaseVez(
          textoNumeroCitaPaciente(obtenerNumeroCitaPaciente(citaSeleccionada))
        )
      : ""
  }
 onWhatsapp={(cita) => abrirWhatsappSoloPaciente(cita)}
  onConfirmar={confirmarCitaDesdeDetalle}
  onEditar={(cita) => {
    setCitaEditar(cita);
    setShowDetalle(false);
    setShowModal(true);
  }}
  onEliminar={async (cita) => {
    if (!cita?.id) return;

    setShowDetalle(false);
    setCitaSeleccionada(null);

    // Mostrar progreso: la eliminación requiere comprobar y liberar el horario.
    Swal.fire({
      title: "Eliminando cita...",
      text: "Actualizando Agenda y disponibilidad de turnos.",
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => Swal.showLoading()
    });

    try {
      await eliminarCitaConHorario(cita.id);
      Swal.close();
      // Reflejar únicamente después de que Firebase confirme la eliminación.
      setCitasDB((actuales) => actuales.filter((c) => c.id !== cita.id));
      mostrarMensajeGuardadoCita("CITA ELIMINADA");
    } catch (error) {
      Swal.close();
      console.error("Error al eliminar cita:", error);
      await Swal.fire({
        icon: "error",
        title: "No se pudo eliminar la cita",
        text: error?.message || "Revisá la conexión e intentá nuevamente."
      });
    }
  }}
/>
{showModalNota && (
  <div className="modal d-block" style={{ background: "rgba(0,0,0,0.5)" }}>
    <div className="modal-dialog modal-dialog-centered">
      <div className="modal-content">

        <div className="modal-header">
          <h5 className="modal-title">
            📝 Nota del día
          </h5>

          <button
            type="button"
            className="btn-close"
            onClick={() => setShowModalNota(false)}
          />
        </div>

        <div className="modal-body">
          <label className="form-label fw-bold">
            Nota para {fechaFormateada}
          </label>

          <textarea
            className="form-control"
            rows="5"
            placeholder="Ej: llamar paciente, confirmar horario, traer estudios, agenda especial, etc."
            value={notaDia}
            onChange={(e) => setNotaDia(e.target.value)}
          />

          <small className="text-muted d-block mt-2">
            Si dejas la nota vacía y guardas, se elimina.
          </small>
        </div>

        <div className="modal-footer d-flex justify-content-between">
          <button
            className="btn btn-outline-danger"
            onClick={eliminarNotaDia}
            disabled={!notaDelDia}
          >
            Eliminar
          </button>

          <div>
            <button
              className="btn btn-secondary me-2"
              onClick={() => setShowModalNota(false)}
            >
              Cancelar
            </button>

            <button
              className="btn btn-info fw-bold"
              onClick={guardarNotaDia}
            >
              Guardar nota
            </button>
          </div>
        </div>

      </div>
    </div>
  </div>
)}
{showModalBloqueo && (
  <div className="modal d-block" style={{ background: "rgba(0,0,0,0.5)" }}>
    <div className="modal-dialog modal-dialog-centered">
      <div className="modal-content">

        <div className="modal-header">
          <h5 className="modal-title">
            🔒  BLOQUEAR AGENDA
          </h5>

          <button
            type="button"
            className="btn-close"
            onClick={() => setShowModalBloqueo(false)}
          />
        </div>

        <div className="modal-body">
          <label className="form-label fw-bold">
            Motivo del bloqueo:
          </label>

          <textarea
            className="form-control"
            rows="4"
            placeholder="Ej: vacaciones, congreso, trámite, licencia médica..."
            value={motivoBloqueo}
            onChange={(e) => setMotivoBloqueo(e.target.value)}
          />
        </div>

        <div className="modal-footer">
          <button
            className="btn btn-secondary"
            onClick={() => setShowModalBloqueo(false)}
          >
            Cancelar
          </button>

          <button
            className="btn btn-danger"
            onClick={guardarBloqueoDia}
          >
            Bloquear
          </button>
        </div>

      </div>
    </div>
  </div>
)}

{citaParaDescargar && (

  <div
    ref={comprobanteRef}
    className="comprobante-premium-b"
  >

    {/* HEADER */}
    <div className="premium-b-header">

      <div className="premium-b-identidad">

        <img
          src={logo}
          alt="Dr. Reuma"
          className="premium-b-logo"
        />

        <div>
          <strong>Dr. Tony Vélez</strong>
          <span>Médico Reumatólogo</span>
        </div>

      </div>


      <div className="premium-b-confirmado">
        <FaCheckCircle />
        <span>TURNO CONFIRMADO</span>
      </div>

    </div>


    {/* TÍTULO */}
    <div className="premium-b-titulo">
      COMPROBANTE DE CITA
    </div>


    {/* CARD PRINCIPAL */}
    <div className="premium-b-card">

      {/* PACIENTE + PRECIO */}
      <div className="premium-b-paciente-row">

        <div className="premium-b-paciente">

          <small>PACIENTE</small>

          <h1>
            {capitalizarNombre(
              citaParaDescargar?.nombre || ""
            )}
          </h1>

        </div>


        <div className="premium-b-precio">

          <small>VALOR CONSULTA</small>

          <strong>
            {obtenerValorConsultaCita(
              citaParaDescargar
            )}
          </strong>

          <span>
            {obtenerTextoTipoConsulta(
              citaParaDescargar
            )}
          </span>

        </div>

      </div>


      {/* FECHA + HORA */}
      <div className="premium-b-grid">

        <div className="premium-b-dato">

          <div className="premium-b-icono">
            <FaCalendarAlt />
          </div>

          <div>
            <small>FECHA</small>

            <strong>
              {formatearFechaComprobante(
                citaParaDescargar?.fecha
              )}
            </strong>
          </div>

        </div>


        <div className="premium-b-dato">

          <div className="premium-b-icono">
            <FaClock />
          </div>

          <div>
            <small>HORA</small>

            <strong>
              {citaParaDescargar?.hora} hs
            </strong>
          </div>

        </div>


        {/* LUGAR */}
        <div className="premium-b-dato premium-b-full">

          <div className="premium-b-icono">
            <FaMapMarkerAlt />
          </div>

          <div>
            <small>LUGAR</small>

            {citaParaDescargar?.tipo === "virtual" ? (

              <strong>
                Consulta por videollamada
              </strong>

            ) : (

              <strong>
                San Martín 1355
                <span>
                  Consultorios Externos · Clínica San Agustín
                </span>
                <span>
                  Neuquén Capital
                </span>
              </strong>

            )}

          </div>

        </div>


        {/* MÉDICO */}
        <div className="premium-b-dato premium-b-full">

          <div className="premium-b-icono">
            <FaUserMd />
          </div>

          <div>
            <small>MÉDICO ESPECIALISTA</small>

            <strong>
              Dr. Tony Vélez
              <span>Reumatólogo</span>
            </strong>
          </div>

        </div>

      </div>

    </div>


    {/* FOOTER */}
    <div className="premium-b-footer">

      <div className="premium-b-contacto">

        <FaWhatsapp />

        <div>
          <small>WHATSAPP</small>
          <strong>+54 9 299 509 5471</strong>
        </div>

      </div>


      <span>
        Clínica San Agustín · Neuquén
      </span>

    </div>

  </div>

)}

</div>
  ); 
}

export default Citas;
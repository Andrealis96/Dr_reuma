import { Modal, Button } from "react-bootstrap";
import { InputGroup, Form } from "react-bootstrap";
import { useEffect, useState } from "react";
import {
  formatearNombre,
  soloNumeros,
  formatearCredencial,
  formatearObraSocial,
  formatearFechaNacimiento,
  validarFechaNacimiento,
  generarNombreCompleto
} from "../utils/validacionesPaciente";
import {
  FaUser,
  FaUserCheck,
  FaWhatsapp,
  FaIdCard,
  FaBirthdayCake,
  FaShieldAlt,
  FaVenusMars,
  FaStethoscope,
  FaCalendarAlt,
  FaClock,
  FaSearch,
  FaLaptopMedical,
  FaCreditCard
} from "react-icons/fa";


/* FECHA DE NACIMIENTO PARA EDITAR
   AAAA-MM-DD -> DD-MM-AAAA */

const formatearNacimientoParaEditar = (valor = "") => {
  if (!valor) return "";

  const fecha = String(valor).trim();

  // Formato que llega desde Servicios
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    const [anio, mes, dia] = fecha.split("-");
    return `${dia}-${mes}-${anio}`;
  }

  // Si ya está en DD/MM/AAAA
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(fecha)) {
    return fecha.replaceAll("/", "-");
  }

  // Si ya está en DD-MM-AAAA
  return fecha;
};



function ModalCita({
  show,
  onHide,
  onGuardar,
  citaEditar,
  fechaSeleccionada,
  horaPreseleccionada,
  horariosDisponibles,
  tipoPreseleccionado,
  modalidadesPorFecha = {},
  citasPrevias = [],
  obtenerHorariosDisponibles
}) {
  const [nombre, setNombre] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [telefono, setTelefono] = useState("");
  const [fecha, setFecha] = useState("");
  const [Dni, setDni] = useState("");
  const [hora, setHora] = useState("");
  const [tipo, setTipo] = useState("presencial");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [obraSocial, setObraSocial] = useState("");

  const [numeroCredencial, setNumeroCredencial] = useState("");
  const [sexo, setSexo] = useState("Femenino");
  const [motivoConsulta, setMotivoConsulta] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [horasDisponibles, setHorasDisponibles] = useState([]);

  const obtenerTipoPorFecha = (fechaISO) => {
    if (!fechaISO) return "presencial";
    const especial = modalidadesPorFecha[fechaISO];
    if (especial === "presencial" || especial === "virtual") return especial;
    const [anio, mes, dia] = fechaISO.split("-").map(Number);
    return new Date(anio, mes - 1, dia).getDay() === 6 ? "virtual" : "presencial";
  };

  const [busquedaPacienteModal, setBusquedaPacienteModal] = useState("");

const limpiarTelefono10 = (telefono = "") => {
  let numero = telefono.toString().replace(/\D/g, "");

  if (!numero) return "";

  if (numero.startsWith("00")) {
    numero = numero.slice(2);
  }

  if (numero.startsWith("549") && numero.length >= 13) {
    numero = numero.slice(3);
  }

  if (numero.startsWith("54") && numero.length >= 12) {
    numero = numero.slice(2);
  }

  if (numero.startsWith("9") && numero.length === 11) {
    numero = numero.slice(1);
  }

  if (numero.startsWith("0") && numero.length === 11) {
    numero = numero.slice(1);
  }

  if (numero.length > 10) {
    numero = numero.slice(-10);
  }

  return numero;
};

const handleFechaChange = (e) => {
  const nuevaFecha = e.target.value;

  if (citaEditar && nuevaFecha !== citaEditar.fecha) {
    setHora("");
  }

  setFecha(nuevaFecha);
  setTipo(obtenerTipoPorFecha(nuevaFecha));
};

useEffect(() => {
  if (citaEditar) {
    setNombre(citaEditar.nombres ?? citaEditar.nombre ?? "");
    setApellidos(citaEditar.apellidos ?? "");
    setTelefono(citaEditar.telefono || "");
    setDni(citaEditar.Dni || "");
    setFecha(citaEditar.fecha || "");
    setHora(citaEditar.hora || "");
    setTipo(citaEditar.tipo || "presencial");

    setFechaNacimiento(
  formatearNacimientoParaEditar(citaEditar.fechaNacimiento)
);
    setObraSocial(citaEditar.obraSocial || "");
    setNumeroCredencial(citaEditar.numeroCredencial || "");
    setSexo(citaEditar.sexo || "");
    setMotivoConsulta(citaEditar.motivoConsulta || "");
  } else {
    setNombre("");
    setApellidos("");
    setTelefono("");
    setDni("");
    setHora("");
    setTipo("presencial");

    setFechaNacimiento("");
    setObraSocial("");
    setNumeroCredencial("");
    setSexo("Femenino");
    setMotivoConsulta("");
  }
}, [citaEditar]);

  // fecha y hora seleccionada
useEffect(() => {
  if (fechaSeleccionada && !citaEditar) {
    setFecha(fechaSeleccionada);
    setTipo(tipoPreseleccionado || obtenerTipoPorFecha(fechaSeleccionada));
  }
}, [fechaSeleccionada, tipoPreseleccionado, citaEditar]);

useEffect(() => {
  if (!show) return;

  if (citaEditar) return;

  setHora(horaPreseleccionada || "");
}, [show, horaPreseleccionada, citaEditar]);

useEffect(() => {
  if (show) {
    if (!citaEditar) {
      setNombre("");
      setApellidos("");
      setTelefono("");
      setDni("");
      setTipo(tipoPreseleccionado || obtenerTipoPorFecha(fechaSeleccionada));

      setFechaNacimiento("");
      setObraSocial("");
      setNumeroCredencial("");
      setSexo("Femenino");
      setMotivoConsulta("");

      // ❌ NO borres hora si viene preseleccionada
      if (!horaPreseleccionada) {
        setHora("");
      }
    }
  }
}, [show, citaEditar, horaPreseleccionada, tipoPreseleccionado, fechaSeleccionada]);

useEffect(() => {
  const cargar = async () => {
    if (!fecha || !obtenerHorariosDisponibles) return;

    const horarios = await obtenerHorariosDisponibles(fecha);

    console.log("FECHA MODAL:", fecha);
    console.log("HORARIOS DISPONIBLES:", horarios);
    console.log("CITA EDITAR:", citaEditar);

    setHorasDisponibles(horarios);
  };

  cargar();
}, [fecha, obtenerHorariosDisponibles]);


const handleGuardar = async () => {
  if (!nombre.trim() || !fecha || !hora) return;

  if (
    fechaNacimiento &&
    !validarFechaNacimiento(fechaNacimiento)
  ) {
    alert("Ingresá una fecha de nacimiento válida.");
    return;
  }

  const nombresFinal = formatearNombre(nombre).trim();
  const apellidosFinal = formatearNombre(apellidos).trim();

  if (guardando) return;
  setGuardando(true);

  try {
    const ok = await onGuardar({
    nombres: nombresFinal,
    apellidos: apellidosFinal,
    nombre: generarNombreCompleto(nombresFinal, apellidosFinal),
    telefono,
    Dni: soloNumeros(Dni),
    fecha,
hora,
tipo: tipo === "virtual" ? "virtual" : "presencial",
fechaNacimiento,
    obraSocial: formatearObraSocial(obraSocial).trim(),
    numeroCredencial: formatearCredencial(numeroCredencial),
    sexo,
    motivoConsulta: motivoConsulta.trim(),
  });

    if (ok !== false) {
      onHide();
    }
  } catch (error) {
    console.error("Error inesperado guardando la cita:", error);
    alert("No se pudo guardar la cita. Revisá la conexión e intentá nuevamente.");
  } finally {
    setGuardando(false);
  }
};

  const normalizarTexto = (texto = "") =>
  texto
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const pacientesFiltradosModal =
  busquedaPacienteModal.trim() === ""
    ? []
    : citasPrevias
        .filter((c) => {
          const texto = normalizarTexto(busquedaPacienteModal);

          return (
            normalizarTexto(c.nombre).includes(texto) ||
            c.Dni?.toString().includes(busquedaPacienteModal.trim()) ||
            c.dni?.toString().includes(busquedaPacienteModal.trim())
          );
        })
        .sort((a, b) => {
          const fechaA = new Date(`${a.fecha}T${a.hora || "00:00"}`);
          const fechaB = new Date(`${b.fecha}T${b.hora || "00:00"}`);
          return fechaB - fechaA;
        })
        .slice(0, 6);


        

const formatearFechaBuscador = (fecha = "") => {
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



const seleccionarPacientePrevio = (cita) => {
  setNombre(cita.nombres ?? cita.nombre ?? "");
  setApellidos(cita.apellidos ?? "");
  setTelefono(cita.telefono || "");
  setDni(cita.Dni || cita.dni || "");

  setFechaNacimiento(
  formatearNacimientoParaEditar(cita.fechaNacimiento)
);
  setObraSocial(cita.obraSocial || "");
  setNumeroCredencial(cita.numeroCredencial || "");
  setSexo(cita.sexo || "");

  setBusquedaPacienteModal("");
};

  return (
    <Modal
      show={show}
      onHide={guardando ? () => {} : onHide}
      backdrop={guardando ? "static" : true}
      keyboard={!guardando}
      centered
      className="modal-cita-form"
    >

      <Modal.Header className="cabecera-detallecita" closeButton>
        <Modal.Title>
          {citaEditar ? "EDITAR CITA" : "NUEVA CITA"}
        </Modal.Title>
      </Modal.Header>

      <Modal.Body>

        {!citaEditar && (
  <div className="modal-paciente-buscador mb-3">
    <div className="modal-paciente-search">
      <FaSearch />

      <input
        type="text"
        className="form-control"
        placeholder="DNI O NOMBRE YA REGISTRADO ANTES...."
        value={busquedaPacienteModal}
        onChange={(e) => setBusquedaPacienteModal(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        spellCheck="false"
      />

      {busquedaPacienteModal && (
        <button
          type="button"
          onClick={() => setBusquedaPacienteModal("")}
        >
          ×
        </button>
      )}
    </div>

    {pacientesFiltradosModal.length > 0 && (
      <div className="modal-paciente-resultados">
        {pacientesFiltradosModal.map((cita) => (
          <button
            key={cita.id}
            type="button"
            className="modal-paciente-item"
            onClick={() => seleccionarPacientePrevio(cita)}
          >
            <div>
              <strong>{cita.nombre}</strong>

              <span>
                DNI: {cita.Dni || cita.dni || "Sin DNI"} · Tel: {cita.telefono || "Sin teléfono"}
              </span>

              <small>
                Última cita: {formatearFechaBuscador(cita.fecha)} - {cita.hora || "-"} hs
              </small>
            </div>

            <FaUserCheck />
          </button>
        ))}
      </div>
    )}

  </div>
)}

        <InputGroup className="mb-2 celeste">
  <InputGroup.Text>
    <FaUser className="celeste" />
  </InputGroup.Text>

  <Form.Control
    placeholder="Nombres"
    value={nombre}
    onChange={(e) =>
      setNombre(formatearNombre(e.target.value))
    }
  />

  <Form.Control
    placeholder="Apellidos"
    value={apellidos}
    onChange={(e) =>
      setApellidos(formatearNombre(e.target.value))
    }
  />
</InputGroup>

        <InputGroup className="mb-2">
            <InputGroup.Text>
                <FaIdCard  className="celeste"/>
            </InputGroup.Text>

            <Form.Control
                placeholder="DNI"
                value={Dni}
                onChange={(e) => setDni(soloNumeros(e.target.value))}
            />
        </InputGroup>

        <InputGroup className="mb-2">
          <InputGroup.Text>
            <FaBirthdayCake  className="celeste"/>
          </InputGroup.Text>

          <Form.Control
              type="text"
              inputMode="numeric"
              placeholder="DD-MM-AAAA"
              maxLength="10"
              value={fechaNacimiento}
              onChange={(e) => {
                let valor = e.target.value.replace(/\D/g, "");

                if (valor.length > 8) {
                  valor = valor.slice(0, 8);
                }

                if (valor.length >= 5) {
                  valor = `${valor.slice(0, 2)}-${valor.slice(2, 4)}-${valor.slice(4)}`;
                } else if (valor.length >= 3) {
                  valor = `${valor.slice(0, 2)}-${valor.slice(2)}`;
                }

                setFechaNacimiento(valor);
              }}
            />
        </InputGroup>

        <InputGroup className="mb-2">
          <InputGroup.Text>
            <FaShieldAlt  className="celeste"/>
          </InputGroup.Text>

          
          
            <Form.Control
              type="text"
              placeholder="OBRA SOCIAL"
              value={obraSocial}
              onChange={(e) =>
  setObraSocial(formatearObraSocial(e.target.value))
}
              autoComplete="off"
            />
        </InputGroup>

        <InputGroup className="mb-2 cita-campo-ancho cita-motivo-ancho">
          <InputGroup.Text>
            <FaStethoscope className="celeste"/>
          </InputGroup.Text>

          <Form.Control
            as="textarea"
            rows={1}
            placeholder="Motivo de consulta"
            value={motivoConsulta}
            onChange={(e) => setMotivoConsulta(e.target.value)}
          />
        </InputGroup>

        <InputGroup className="mb-2 cita-campo-ancho ">
            <InputGroup.Text>
                <FaWhatsapp  className="celeste"/>
            </InputGroup.Text>

            <Form.Control
                placeholder="Teléfono"
                inputMode="numeric"
                value={telefono}
                onChange={(e) => setTelefono(limpiarTelefono10(e.target.value))}
                onPaste={(e) => {
                  e.preventDefault();

                  const textoPegado = e.clipboardData.getData("text");
                  const telefonoLimpio = limpiarTelefono10(textoPegado);

                  setTelefono(telefonoLimpio);
                }}
              />
        </InputGroup>

        
<InputGroup className="mb-2">
  <InputGroup.Text>
    <FaCreditCard className="celeste" />
  </InputGroup.Text>

  <Form.Control
    type="text"
    placeholder="N.º DE CREDENCIAL (OPCIONAL)"
    value={numeroCredencial}
    onChange={(e) =>
      setNumeroCredencial(
  formatearCredencial(e.target.value)
)
    }
    maxLength={40}
    autoComplete="off"
  />
</InputGroup>


        <InputGroup className="mb-2">
          <InputGroup.Text>
            <FaVenusMars className="celeste"/>
          </InputGroup.Text>

          <Form.Select
            value={sexo}
            onChange={(e) => setSexo(e.target.value)}
          >
            <option value="">Seleccione sexo</option>
            <option value="Masculino">Masculino</option>
            <option value="Femenino">Femenino</option>
          </Form.Select>
        </InputGroup>

        <InputGroup className="mb-2">
            <InputGroup.Text>
                <FaCalendarAlt  className="celeste"/>
            </InputGroup.Text>

            <Form.Control
              type="date"
              value={fecha}
              onChange={handleFechaChange}
            />
            </InputGroup>

        {/* El usuario administrativo puede elegir una modalidad distinta a la del día. */}
        <InputGroup className="mb-2">
          <InputGroup.Text>
            <FaLaptopMedical className="celeste" />
          </InputGroup.Text>
          <Form.Select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            aria-label="Modalidad de esta cita"
          >
            <option value="presencial">Presencial</option>
            <option value="virtual">Virtual / videollamada</option>
          </Form.Select>
        </InputGroup>

        <InputGroup className="mb-2">
            <InputGroup.Text>
                <FaClock className="celeste"/>
            </InputGroup.Text>

            <Form.Select
                value={hora}
                onChange={(e) => setHora(e.target.value)}
            >
                <option value="">Selecciona hora</option>

                {citaEditar &&
                fecha === citaEditar.fecha &&
                !horasDisponibles.includes(citaEditar.hora) && (
                    <option value={citaEditar.hora}>
                      {citaEditar.hora}
                    </option>
                )}

                {horasDisponibles.map((h, i) => (
                  <option key={i} value={h}>
                    {h}
                  </option>
                ))}
            </Form.Select>
            </InputGroup>

      </Modal.Body>

      <Modal.Footer>

        <Button variant="secondary" onClick={onHide} disabled={guardando}>
          CANCELAR
        </Button>

        <Button onClick={handleGuardar} disabled={guardando}>
          {guardando ? "GUARDANDO..." : "GUARDAR"}
        </Button>

      </Modal.Footer>

    </Modal>
  );
}

export default ModalCita;
const contacts = [
  {name:"José García", phone:"600123456"},
  {name:"Pedro López", phone:"611234567"},
  {name:"María Sánchez", phone:"622345678"}
];

const calendars = {
  gerencia:"gerenciavirgendelcastillo@gmail.com",
  torres:"torresylopez@gmail.com",
  pesados:"vehículospesadoaolallavirgen@gmail.com"
};

const $ = id => document.getElementById(id);
let selected = null;

function status(message){ $("status").textContent = message; }

function renderResults(query){
  const list = $("list");
  list.innerHTML = "";
  const q = query.trim().toLowerCase();
  const matches = contacts.filter(c => c.name.toLowerCase().includes(q));
  $("results").hidden = !q;

  if(q && matches.length === 0){
    list.innerHTML = '<div class="empty">No se encontró ese contacto.</div>';
    return;
  }

  matches.forEach(c => {
    const row = document.createElement("div");
    row.className = "contact-row";
    const b = document.createElement("button");
    b.className = "pick";
    b.textContent = `${c.name} · ${c.phone}`;
    b.addEventListener("click", () => selectContact(c));
    const w = document.createElement("button");
    w.className = "send";
    w.textContent = "💬";
    w.setAttribute("aria-label", "Enviar WhatsApp a " + c.name);
    w.addEventListener("click", () => {
      selectContact(c);
      enviarWhatsApp(c);
    });
    row.append(b, w);
    list.appendChild(row);
  });
}

function selectContact(c){
  selected = c;
  $("name").value = c.name;
  $("contact").textContent = `${c.name} · ${c.phone}`;
  $("results").hidden = true;
  status("Contacto seleccionado.");
}

$("name").addEventListener("input", e => renderResults(e.target.value));

$("calendar").addEventListener("change", () => {
  localStorage.setItem("assignedCalendar", $("calendar").value);
  status("Calendario asignado guardado en esta PWA.");
});

$("duration").addEventListener("change", () => {
  localStorage.setItem("duration", $("duration").value);
  status("Duración predeterminada guardada.");
});

const savedCalendar = localStorage.getItem("assignedCalendar");
const savedDuration = localStorage.getItem("duration");
if(savedCalendar && calendars[savedCalendar]) $("calendar").value = savedCalendar;
if(savedDuration) $("duration").value = savedDuration;

$("call").addEventListener("click", () => {
  if(!selected){ status("Selecciona primero un contacto."); return; }
  location.href = "tel:" + selected.phone;
});

// Abre WhatsApp con el contacto y, si hay, el mensaje escrito.
function enviarWhatsApp(contacto){
  const numero = "34" + contacto.phone.replace(/\D/g, "");
  const mensaje = $("message").value.trim();
  let url = "https://wa.me/" + numero;
  if(mensaje) url += "?text=" + encodeURIComponent(mensaje);
  location.href = url;
}

$("wa").addEventListener("click", () => {
  if(!selected){ status("Selecciona primero un contacto."); return; }
  enviarWhatsApp(selected);
});

function escapeICS(value){
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function icsDate(d){
  const pad = n => String(n).padStart(2,"0");
  return `${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

$("add").addEventListener("click", () => {
  if(!selected){ status("Selecciona primero un contacto."); return; }

  const calendar = calendars[$("calendar").value];
  const duration = Number($("duration").value);
  const start = new Date();
  start.setMinutes(Math.ceil(start.getMinutes()/5)*5 + 5, 0, 0);
  const end = new Date(start.getTime() + duration * 60000);

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "PRODID:-//Agenda Rapida//ES",
    "BEGIN:VEVENT",
    "UID:" + Date.now() + "@agenda-rapida",
    "DTSTAMP:" + icsDate(new Date()),
    "DTSTART:" + icsDate(start),
    "DTEND:" + icsDate(end),
    "SUMMARY:" + escapeICS(selected.name),
    "DESCRIPTION:" + escapeICS("Calendario elegido: " + calendar),
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const blob = new Blob([ics], {type:"text/calendar;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cita-" + selected.name.replace(/\s+/g,"-") + ".ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  $("next").textContent = `${start.toLocaleDateString("es-ES")} · ${start.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})}–${end.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})} · ${calendar}`;
  status("Evento generado. En el iPhone, abre el archivo .ics con Calendario y comprueba en qué calendario permite guardarlo.");
});

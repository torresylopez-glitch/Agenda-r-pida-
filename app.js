const testContacts = [
  {name:"José García", phone:"600123456"},
  {name:"Pedro López", phone:"611234567"},
  {name:"María Sánchez", phone:"622345678"}
];

// Si se importaron contactos, se usan esos; si no, los de prueba.
let contacts = loadContacts();

function loadContacts(){
  try {
    const saved = JSON.parse(localStorage.getItem("contacts"));
    if(Array.isArray(saved) && saved.length) return saved;
  } catch(e) {}
  return testContacts;
}

function hasImported(){
  return contacts !== testContacts;
}

const calendars = {
  gerencia:"gerenciavirgendelcastillo@gmail.com",
  torres:"torresylopez@gmail.com",
  pesados:"vehículospesadoaolallavirgen@gmail.com"
};

const $ = id => document.getElementById(id);
let selected = null;

function status(message){ $("status").textContent = message; }

// Quita mayúsculas y tildes: "José" y "jose" se encuentran igual.
function normalize(text){
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function renderResults(query){
  const list = $("list");
  list.innerHTML = "";
  const q = normalize(query.trim());
  const matches = contacts.filter(c => normalize(c.name).includes(q)).slice(0, 30);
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
  location.href = "tel:" + selected.phone.replace(/[^\d+]/g, "");
});

// Deja el teléfono como lo pide WhatsApp: con prefijo de país y sin espacios.
// "600 12 34 56" → "34600123456" · "+34 600..." → "34600..." · "0044..." → "44..."
function whatsappNumber(phone){
  let n = phone.replace(/\D/g, "");
  if(n.startsWith("00")) n = n.slice(2);
  if(n.length === 9) n = "34" + n;
  return n;
}

// Abre WhatsApp con el contacto y, si hay, el mensaje escrito.
function enviarWhatsApp(contacto){
  const numero = whatsappNumber(contacto.phone);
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

// ---------- Importar contactos desde un archivo .vcf ----------

// Lee el texto de un archivo de contactos (vCard) y devuelve [{name, phone}].
function parseVCard(text){
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const result = [];
  let card = null;
  for(const line of lines){
    const upper = line.toUpperCase();
    if(upper.startsWith("BEGIN:VCARD")) card = {name:"", n:"", phones:[]};
    else if(upper.startsWith("END:VCARD")){
      if(card){
        const name = card.name || card.n;
        const phone = card.phones.find(p => p.mobile) || card.phones[0];
        if(name && phone) result.push({name, phone: phone.value});
      }
      card = null;
    }
    else if(card){
      const i = line.indexOf(":");
      if(i < 0) continue;
      const key = line.slice(0, i).toUpperCase();
      const value = unescapeVCard(line.slice(i + 1)).trim();
      const field = key.split(";")[0].split(".").pop();
      if(field === "FN") card.name = value;
      else if(field === "N") card.n = value.split(";").slice(0, 2).reverse().join(" ").trim();
      else if(field === "TEL" && value) card.phones.push({value, mobile: /CELL|IPHONE|MOBILE/.test(key)});
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function unescapeVCard(v){
  return v.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1");
}

function updateImportInfo(){
  $("importInfo").textContent = hasImported()
    ? `Tienes ${contacts.length} contactos importados, guardados solo en este teléfono.`
    : "Ahora usas 3 contactos de prueba.";
  $("clearContacts").hidden = !hasImported();
  $("resultsTitle").textContent = hasImported() ? "Contactos" : "Contactos de prueba";
}

$("importBtn").addEventListener("click", () => $("vcf").click());

$("vcf").addEventListener("change", async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if(!file) return;
  const found = parseVCard(await file.text());
  if(found.length === 0){
    status("No encontré contactos con teléfono en ese archivo. Comprueba que es un archivo .vcf.");
    return;
  }
  contacts = found;
  try { localStorage.setItem("contacts", JSON.stringify(found)); }
  catch(err) { status("Contactos cargados, pero no se pudieron guardar para la próxima vez."); updateImportInfo(); return; }
  updateImportInfo();
  status(`Importados ${found.length} contactos. Escribe un nombre para buscar.`);
});

$("clearContacts").addEventListener("click", () => {
  try { localStorage.removeItem("contacts"); } catch(e) {}
  contacts = testContacts;
  selected = null;
  $("contact").textContent = "Ninguno seleccionado";
  updateImportInfo();
  status("Contactos importados borrados. Vuelves a los de prueba.");
});

updateImportInfo();

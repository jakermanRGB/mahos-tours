/* Maho's Tours · herramientas WebMCP para agentes en el navegador.
   Lee window.NEGOCIO (datos.js). Solo consulta datos y arma el link de WhatsApp:
   no reserva ni cobra nada; Maho's confirma lugar y pago por WhatsApp. */
(function () {
  'use strict';
  const mc = navigator.modelContext;
  const N = window.NEGOCIO;
  if (!mc || typeof mc.registerTool !== 'function' || !N) return;

  const L = (o, lang) => (o && typeof o === 'object' && !Array.isArray(o)) ? (o[lang] || o.es) : o;
  const money = (n) => '$' + Number(n).toLocaleString('en-US') + ' MXN';

  function catalog(lang) {
    const tours = N.tours.map((t) => ({
      id: t.id,
      name: L(t.nombre, lang),
      type: t.tipo === 'compartido' ? 'shared' : 'private',
      summary: L(t.linea, lang),
      duration_hours: t.duracion,
      schedule: t.horario || (lang === 'en' ? 'Confirmed by WhatsApp' : 'Se confirma por WhatsApp'),
      departure: L(N.salidas[t.salida].nombre, lang),
      max_guests: t.capacidad || null,
      activities: L(t.actividades, lang),
      includes: L(t.incluye, lang),
      not_included: t.noincluye ? L(t.noincluye, lang) : [],
      note: t.nota ? L(t.nota, lang) : null,
      prices: t.precios.map((p) => ({ label: L(p.etiqueta, lang), amount_mxn: p.monto, per: p.por === 'persona' ? 'person' : 'boat' }))
    }));
    N.yates.forEach((y) => tours.push({
      id: 'yate:' + y.id,
      name: L(y.nombre, lang),
      type: 'private yacht',
      duration_hours: 8,
      departure: L(N.salidas.marina.nombre, lang),
      max_guests: y.personas,
      includes: L(y.a_bordo, lang).concat(L(N.yate_menu, lang)),
      prices: [{ label: lang === 'en' ? 'Per yacht' : 'Por yate', amount_mxn: y.precio, per: 'boat' }]
    }));
    return tours;
  }

  function findTour(id, lang) {
    const all = catalog(lang);
    const k = String(id || '').toLowerCase().trim();
    return all.find((t) => t.id === k) || all.find((t) => t.name.toLowerCase().includes(k));
  }

  const out = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] });
  const langProp = { type: 'string', enum: ['es', 'en'], description: 'Response language. Default "es".' };

  const tools = [
    {
      name: 'list_tours',
      description: "List every tour and private yacht Maho's Tours offers in La Paz, Baja California Sur, with duration, departure point, what is included and prices in MXN.",
      inputSchema: { type: 'object', properties: { lang: langProp } },
      annotations: { readOnlyHint: true },
      execute: async (a = {}) => out(catalog(a.lang === 'en' ? 'en' : 'es'))
    },
    {
      name: 'get_tour',
      description: "Get full details of one Maho's Tours tour or yacht by id (from list_tours) or by name.",
      inputSchema: { type: 'object', properties: { tour_id: { type: 'string', description: 'Tour id like "tiburon", "es-balandra", "cerralvo", "yate:sea-ray-40", or part of its name.' }, lang: langProp }, required: ['tour_id'] },
      annotations: { readOnlyHint: true },
      execute: async (a = {}) => {
        const t = findTour(a.tour_id, a.lang === 'en' ? 'en' : 'es');
        return t ? out(t) : out('Tour not found. Call list_tours to see valid ids.');
      }
    },
    {
      name: 'get_booking_link',
      description: "Build a WhatsApp link that opens a pre-filled booking request to Maho's Tours with the chosen tour, date and group size. It does not book or charge anything: the user sends the message and Maho's confirms availability and payment by WhatsApp (answered daily 9:00–19:00, La Paz time).",
      inputSchema: {
        type: 'object',
        properties: {
          tour_id: { type: 'string', description: 'Tour id from list_tours.' },
          date: { type: 'string', description: 'Desired date, e.g. 2027-01-15.' },
          guests: { type: 'integer', minimum: 1, description: 'Number of people.' },
          lang: langProp
        },
        required: ['tour_id']
      },
      annotations: { readOnlyHint: true },
      execute: async (a = {}) => {
        const lang = a.lang === 'en' ? 'en' : 'es';
        const t = findTour(a.tour_id, lang);
        if (!t) return out('Tour not found. Call list_tours to see valid ids.');
        const lines = lang === 'en'
          ? ["Hi Maho's Tours! 👋🌊", "I found your website and I'm interested in:", '', `Tour: ${t.name}`]
          : ["¡Hola Maho's Tours! 👋🌊", 'Vi su página y me interesa:', '', `Tour: ${t.name}`];
        if (a.date) lines.push((lang === 'en' ? '📅 Date: ' : '📅 Fecha: ') + a.date);
        if (a.guests) lines.push((lang === 'en' ? '👥 Guests: ' : '👥 Personas: ') + a.guests);
        lines.push('', lang === 'en' ? 'Do you have space? 🙌' : '¿Tienen lugar? 🙌');
        const text = lines.join('\n');
        return out({
          whatsapp_url: `https://wa.me/${N.whatsapp}?text=${encodeURIComponent(text)}`,
          message: text,
          price_reference: t.prices.map((p) => `${p.label}: ${money(p.amount_mxn)}`),
          note: lang === 'en' ? "Not booked yet: Maho's confirms space and payment by WhatsApp." : 'Aún no está reservado: Maho\'s confirma lugar y pago por WhatsApp.'
        });
      }
    }
  ];

  tools.forEach((t) => { try { mc.registerTool(t); } catch (e) { /* herramienta ya registrada o API distinta */ } });
})();

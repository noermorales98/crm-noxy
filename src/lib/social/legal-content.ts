// Texto base de las páginas legales del Social Hub. Es un texto de partida: conviene una revisión legal antes de la revisión de Meta.
export type LegalSection = { title: string; body: string[] };
export type LegalPage = { title: string; intro: string; notice: string; sections: LegalSection[] };

export const LEGAL_UPDATED_AT = "2026-12-02";
export const LEGAL_CONTACT = { email: "info@noxy.digital", whatsapp: "+52 998 172 5547", owner: "Noxy Digital Studio", city: "Cancún, Quintana Roo, México" };

const NOTICE = "Este es un texto base. Conviene que una persona con formación legal lo revise antes de considerarlo definitivo.";
const CONTACT_LINE = `Contacto: ${LEGAL_CONTACT.email} · WhatsApp ${LEGAL_CONTACT.whatsapp}.`;

export const LEGAL_PAGES: { privacidad: LegalPage; terminos: LegalPage; eliminacion: LegalPage } = {
  privacidad: {
    title: "Aviso de privacidad",
    intro: `${LEGAL_CONTACT.owner}, con domicilio en ${LEGAL_CONTACT.city}, es responsable del tratamiento de los datos personales descritos en este aviso.`,
    notice: NOTICE,
    sections: [
      { title: "Datos que recopilamos", body: ["Datos de las personas del equipo que usan el sistema (nombre, correo) y, cuando un cliente autoriza conectar sus redes, el identificador de su cuenta, su nombre público, la foto de perfil y los permisos concedidos.", "Guardamos las imágenes y textos que se preparan para publicar, y el resultado de cada publicación (enlace y fecha). Nunca guardamos contraseñas de redes sociales."] },
      { title: "Para qué los usamos", body: ["Únicamente para publicar contenido en las cuentas que el cliente conectó, mostrar el estado de esas publicaciones y, más adelante, métricas de esas mismas cuentas.", "No usamos estos datos para publicidad ni para perfilar personas."] },
      { title: "Redes e integraciones", body: ["Meta (Facebook e Instagram) mediante el inicio de sesión de Meta. Podrán sumarse TikTok, LinkedIn y Google (YouTube) con los mismos principios.", "Uso Limitado de Google (Google API Services User Data Policy, Limited Use): el uso y la transferencia de la información recibida de las APIs de Google respetarán esa política, incluidos sus requisitos de Uso Limitado. Solo se usa para ofrecer la función que el cliente autorizó y no se usa para publicidad ni para entrenar modelos de inteligencia artificial generales."] },
      { title: "No vendemos tus datos", body: ["No vendemos, alquilamos ni compartimos datos personales con terceros, salvo con los proveedores necesarios para operar (alojamiento y almacenamiento de archivos) y cuando una autoridad competente lo exija."] },
      { title: "Borrado automático de archivos", body: ["Las imágenes subidas que no se publican se borran automáticamente: a las 24 horas, la primera vez que alguien usa el Social Hub después de ese plazo, y como máximo a los 7 días por una regla de caducidad del almacenamiento. Las imágenes de publicaciones que fallaron se conservan hasta 7 días para poder reintentar y después se borran. Al desconectar una cuenta o eliminar un cliente se borran sus archivos y sus datos asociados."] },
      { title: "Seguridad", body: ["Las credenciales de acceso a las redes se guardan cifradas (AES-256-GCM), solo se transmiten por conexiones seguras y solo las usa el servidor. El acceso al sistema es únicamente del equipo de Noxy; los clientes no entran al sistema."] },
      { title: "Cuánto tiempo conservamos los datos", body: ["Mientras la cuenta esté conectada y el cliente siga con nosotros. Al desconectar y borrar datos, se eliminan credenciales, métricas, publicaciones y archivos. Conservamos un registro de auditoría sin credenciales ni contenido, como evidencia de la solicitud."] },
      { title: "Cómo revocar el acceso", body: ["Meta: en Facebook o Instagram, Configuración → Integraciones de empresa (o «Apps y sitios web»), busca la app y pulsa Quitar. Revocar en Meta nos avisa y marcamos las cuentas como desconectadas.", "TikTok: Configuración y privacidad → Seguridad y permisos → Apps y servicios. LinkedIn: Configuración → Privacidad de datos → Servicios que usan tus datos. Google: myaccount.google.com/permissions → elige la app y Quitar acceso.", `También puedes pedirnos que desconectemos y borremos tus datos: ${LEGAL_CONTACT.email}.`] },
      { title: "Derechos ARCO", body: ["Conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP) puedes ejercer tus derechos de Acceso, Rectificación, Cancelación y Oposición (ARCO), y revocar tu consentimiento.", `Escribe a ${LEGAL_CONTACT.email} o por WhatsApp al ${LEGAL_CONTACT.whatsapp} indicando tu nombre y qué derecho quieres ejercer. Respondemos en un plazo máximo de 20 días hábiles.`] },
      { title: "Menores de edad", body: ["El servicio está dirigido a personas mayores de 18 años. No recopilamos a sabiendas datos de menores de 18 años; si detectamos que ocurrió, los eliminamos."] },
      { title: "Cambios a este aviso", body: [`Publicaremos cualquier cambio en esta página con su nueva fecha. Última actualización: ${LEGAL_UPDATED_AT}.`] },
      { title: "Contacto", body: [CONTACT_LINE] },
    ],
  },
  terminos: {
    title: "Términos de servicio",
    intro: `Estos términos regulan el uso del sistema operado por ${LEGAL_CONTACT.owner}, ${LEGAL_CONTACT.city}.`,
    notice: NOTICE,
    sections: [
      { title: "Responsable", body: [`${LEGAL_CONTACT.owner}, ${LEGAL_CONTACT.city}.`] },
      { title: "El servicio", body: ["Noxy ofrece a sus clientes la gestión de contenido y la publicación en sus redes sociales. El acceso al sistema es del equipo de Noxy."] },
      { title: "Autorización del cliente", body: ["Conectar una cuenta implica que su titular autoriza a Noxy a publicar en ella lo que el cliente aprobó. Puede revocar esa autorización en cualquier momento (ver el aviso de privacidad)."] },
      { title: "Contenido", body: ["El cliente declara tener los derechos sobre las imágenes y textos que se publican. Noxy no publicará contenido ilegal ni que incumpla las normas de cada red."] },
      { title: "Límites del servicio", body: ["Las redes sociales pueden cambiar sus reglas o interrumpir su servicio. Noxy no garantiza la disponibilidad continua de las redes ni de los resultados de cada publicación."] },
      { title: "Terminación", body: ["Cualquiera de las partes puede terminar la relación. Al hacerlo se desconectan las cuentas y se borran los datos según el aviso de privacidad."] },
      { title: "Ley aplicable", body: ["Estos términos se rigen por las leyes de México; para su interpretación las partes se someten a los tribunales de Cancún, Quintana Roo."] },
      { title: "Contacto", body: [CONTACT_LINE] },
    ],
  },
  eliminacion: {
    title: "Eliminación de datos",
    intro: "Puedes pedir que borremos los datos que tenemos de tus cuentas conectadas. Estos son los pasos.",
    notice: NOTICE,
    sections: [
      { title: "Desde Facebook o Instagram", body: ["Entra a Configuración → Integraciones de empresa (o «Apps y sitios web»), elige la app y pulsa Quitar, marcando la opción de eliminar los datos. Meta nos avisa y borramos tus datos automáticamente; recibirás un código para consultar el estado de la solicitud."] },
      { title: "Escribiéndonos", body: [`Envía un correo a ${LEGAL_CONTACT.email} o un WhatsApp al ${LEGAL_CONTACT.whatsapp} con el nombre de la cuenta. Te damos un código de solicitud.`] },
      { title: "Qué se borra", body: ["Credenciales de acceso, métricas, publicaciones preparadas y archivos de las cuentas conectadas. Lo ya publicado en tus redes no se borra desde aquí: eso lo controlas en cada red. Conservamos un registro de auditoría sin credenciales ni contenido."] },
      { title: "Plazo", body: ["Completamos la eliminación en un máximo de 30 días. Consulta el estado abriendo esta página con tu código al final de la dirección: /eliminacion-de-datos?code=TU-CÓDIGO."] },
      { title: "Contacto", body: [CONTACT_LINE] },
    ],
  },
};

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

El equipo operativo de Noxy Digital: personas que gestionan leads, empresas, proyectos, ventas, citas, campañas, contenido, documentos y seguimiento comercial durante jornadas de trabajo frecuentes y de alta densidad informativa. Es una herramienta interna: la landing pública y el registro son superficies secundarias.

## Product Purpose

Noxy CRM centraliza la operación comercial y de servicio de la agencia. Debe permitir entender el estado del negocio, localizar información y completar acciones recurrentes con rapidez, confianza y el menor costo cognitivo posible. El éxito se mide por una interfaz coherente que desaparece detrás de la tarea y mantiene la identidad de Noxy en cada superficie interna y pública.

## Positioning

A diferencia de un CRM general (HubSpot, Pipedrive), Noxy CRM está hecho para una agencia de marketing: une ventas, proyectos, contenido y redes sociales en un solo lugar. Además incluye un asistente de IA que trabaja con los datos del CRM, los correos y las reuniones.

## Operating Context

El equipo usa el CRM tanto en ordenador como en el móvil, con el mismo peso: el ordenador para jornadas largas de gestión y el móvil para citas, contenido y avisos sobre la marcha. Ninguna tarea frecuente puede depender solo de una pantalla grande.

## Capabilities and Constraints

Además del CRM interno, hay superficies que ven personas ajenas al equipo y que deben cuidarse especialmente: los formularios públicos (`/form`), la reserva de citas (`/book`, `/schedule`), las cotizaciones que recibe un cliente y los enlaces de aprobación de contenido. Estas superficies llevan la identidad de Noxy, pero no la personalización de tema privada de cada usuario.

## Glosario

- **Deal:** la ficha del pipeline de ventas. Siempre «deal» en la interfaz (antes convivían «lead» y «trato»). «Historial de deals», «Título del deal», «Deals del contacto».
- **Lead:** solo en su sentido de marketing (la persona que llega por un formulario o un video: «capturar leads», «Leads generados») y como nombre de la primera etapa del pipeline.
- **Contacto:** la persona guardada en el CRM. Los indicadores que cuentan contactos dicen «contactos», no «leads».
- **Marca:** cada organización o sub-cuenta del CRM (la que cambias en el menú de cuenta y la lista de `/clientes`). «Tus marcas», «Nueva marca».
- **Cliente (de contenido):** la cuenta para la que se produce contenido en el modo Contenido (`/contenido/clientes`). No se llama «marca» aunque sea una marca propia.

## Brand Personality

Precisa, confiable y ágil. La voz es directa, profesional y contemporánea; comunica dominio técnico sin frialdad y personalidad de marca sin convertir el producto en una pieza promocional. Visualmente, la navegación vive en un marco claro en «L» que encuadra una hoja de contenido: la identidad Noxy está en la estructura, no en la decoración.

## Anti-references

- Clones de Notion que sustituyen identidad por una paleta gris genérica.
- Plantillas SaaS genéricas con gradientes decorativos, glassmorphism o tarjetas repetidas sin jerarquía.
- Interfaces sobredecoradas, con movimiento gratuito o acentos saturados en estados inactivos.
- Controles inconsistentes, tarjetas anidadas, sombras amplias y redondeos exagerados.
- Etiquetas diminutas en mayúsculas que sacrifican legibilidad por apariencia.

## Design Principles

1. **La tarea primero.** La marca refuerza acciones, selección y orientación; nunca compite con los datos ni con el flujo de trabajo.
2. **Una sola gramática.** Botones, campos, navegación y estados se comportan igual en todo el CRM y en las superficies públicas.
3. **Densidad con respiración.** La información puede ser compacta, pero las relaciones se expresan con ritmo, alineación y espacio, no con capas de tarjetas.
4. **Contraste con intención.** El color saturado es escaso y funcional. Obsidiana estructura; Índigo dirige; Lima destaca momentos puntuales.
5. **Movimiento con intención.** Las pantallas entran con entradas escalonadas breves y los controles responden al hover y a la pulsación; todo comunica jerarquía o estado y se anula con movimiento reducido. Los formularios públicos funcionan sin animaciones.
6. **Personalización con límites.** Cada usuario puede elegir una paleta clara para su espacio privado; la preferencia se sincroniza entre dispositivos sin alterar la identidad de superficies públicas ni los colores de los datos.

## Accessibility & Inclusion

Objetivo WCAG 2.2 AA: contraste mínimo de 4.5:1 para texto normal y 3:1 para texto grande y elementos gráficos; navegación completa por teclado; foco visible; controles táctiles de al menos 44 px en móvil; etiquetas y mensajes comprensibles para lectores de pantalla; color nunca como única señal; y soporte global de `prefers-reduced-motion`. La ruta `/form/:id` no utiliza movimiento bajo ninguna preferencia.

# Sponsors de Builders Hunt

## Activación (Tomás)

1. Aplicá `supabase/migrations/20261212000000_sponsor_bookings.sql` en Supabase.
2. En [Lemon Squeezy → Productos](https://app.lemonsqueezy.com/products), creá **Builders Hunt — Sponsor semanal** con una sola variante, **1 semana**, a **US$50**, pago único (no suscripción). No distribuyas el link genérico del producto ni habilites descuentos. Probalo primero en Test mode con su propia variante, store, API key y firma de webhook.
3. Apuntá `order_created` al webhook existente `https://huevsite.io/api/webhooks/lemon-squeezy` (para pruebas, usá el URL del entorno de prueba). El checkout genera `checkout_data.custom.sponsor_booking_id` automáticamente y Lemon lo devuelve como `meta.custom_data.sponsor_booking_id`. El webhook requiere orden pagada, variante correcta y subtotal de US$50 sin descuentos. No configures custom data ni el retorno a mano.
4. Configurá `LEMON_SPONSOR_VARIANT_ID` y `LEMON_SQUEEZY_STORE_ID` con los IDs numéricos y mantené `LEMON_SQUEEZY_API_KEY` y `LEMON_SQUEEZY_WEBHOOK_SECRET` del mismo entorno. Sin la variante, la compra está cerrada. Confirmá quién publica el bloque en Beehiiv antes de abrir ventas.

## Publicación

En el formulario de reserva, la empresa puede pegar una URL HTTPS o subir un PNG de hasta 4 MB. Los PNG se validan y se redimensionan a hasta 512 px por lado en el servidor, y se guardan como activos públicos en `assets/sponsor/<buyer-id>/`. Al borrar la cuenta se eliminan los logos subidos para reservas canceladas, salvo si también los usa una reserva pendiente o paga. Una reserva pendiente conserva su logo aunque haya vencido el enlace de pago. No hace falta crear otro bucket ni cambiar sus políticas.

Cada intervalo usa la semana ISO de Builders Hunt (lunes a domingo UTC). El feed solo muestra reservas pagas de la semana que se está viendo. En `/admin/sponsors`, elegí la semana ISO, previsualizá y copiá el HTML o el texto a la edición de [Beehiiv](https://app.beehiiv.com/) de esa semana. La publicación es **manual**. El cron semanal no vuelve a enviar mails masivos; su modo `preview=1` también devuelve el bloque de esa semana y `test_email=` sigue restringido a un solo destinatario.

## Reservas pendientes y reembolsos

La base toma una única reserva activa por semana antes de crear el checkout. El enlace vence a los 30 minutos. Una reserva vencida **no se libera automáticamente**: Lemon puede haber cobrado antes del vencimiento pero todavía no haber entregado el webhook. Revisá las reservas `pending` cuya `checkout_expires_at` ya pasó en Supabase y reconciliá contra las órdenes de Lemon. Si hay pago, revisá y reintentá el evento firmado desde Lemon. Solo después de verificar que no hay pago, marcá la fila como `cancelled` (condicioná el UPDATE a `status = 'pending'`). Revisá y reembolsá desde Lemon una orden en conflicto; el webhook no la asigna a otra semana. Para retirar un sponsor reembolsado, confirmá el reembolso completo en Lemon y marcá manualmente su reserva como `cancelled` conservando el ID de la orden. No borres la fila.

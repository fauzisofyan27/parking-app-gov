/**
 * Real-time layer: each connected client joins a room per site so
 * entry/exit events only broadcast to devices watching that site
 * (superadmin dashboards can join multiple site rooms).
 */
export function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    socket.on('site:join', (siteId) => {
      if (typeof siteId === 'string' && siteId) {
        socket.join(`site:${siteId}`);
      }
    });

    socket.on('site:leave', (siteId) => {
      if (typeof siteId === 'string' && siteId) {
        socket.leave(`site:${siteId}`);
      }
    });
  });
}

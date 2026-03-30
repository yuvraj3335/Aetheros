import type { Server as HttpServer } from 'node:http';
import type { Server as HttpsServer } from 'node:https';
import type net from 'node:net';

type AdminTransportServer = HttpServer | HttpsServer;
type LongLivedConnectionCloser = () => void;

export class AdminLifecycleTracker {
  private readonly activeConnections = new Set<net.Socket>();
  private readonly longLivedClosers = new Set<LongLivedConnectionCloser>();

  attach(server: AdminTransportServer): void {
    server.on('connection', (socket) => {
      this.activeConnections.add(socket);
      socket.on('close', () => {
        this.activeConnections.delete(socket);
      });
    });
  }

  registerLongLivedConnection(close: LongLivedConnectionCloser): () => void {
    this.longLivedClosers.add(close);
    return () => {
      this.longLivedClosers.delete(close);
    };
  }

  closeLongLivedConnections(): void {
    for (const close of [...this.longLivedClosers]) {
      try {
        close();
      } catch {
        // Ignore teardown races from already-closing streams.
      }
    }
  }

  closeIdleConnections(server: AdminTransportServer): void {
    server.closeIdleConnections?.();
  }

  destroyRemainingConnections(server: AdminTransportServer): void {
    server.closeAllConnections?.();
    this.closeLongLivedConnections();

    for (const socket of this.activeConnections) {
      socket.destroy();
    }
  }

  get remainingConnections(): number {
    return this.activeConnections.size;
  }
}

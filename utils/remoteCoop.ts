import {useCallback, useEffect, useRef, useState} from 'react';

export interface RemotePlayer {
  id: string;
  isHost: boolean;
}

export interface RemoteCoopTransport {
  isReady: boolean;
  lobbyId: string | null;
  playerId: string | null;
  hostId: string | null;
  players: RemotePlayer[];
  status: string;
  serverInstanceId: string | null;
  serverAddress: string;
  setServerAddress: (address: string) => void;
  createLobby: () => void;
  joinLobby: (lobbyId: string) => void;
  sendEvent: (event: unknown) => void;
}

export function useRemoteCoop(onEvent: (event: unknown) => void): RemoteCoopTransport {
  const socketRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const [isReady, setIsReady] = useState(false);
  const [lobbyId, setLobbyId] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [hostId, setHostId] = useState<string | null>(null);
  const [players, setPlayers] = useState<RemotePlayer[]>([]);
  const [status, setStatus] = useState('Create a lobby or enter a lobby code.');
  const [serverInstanceId, setServerInstanceId] = useState<string | null>(null);
  const [serverAddress, setServerAddressState] = useState(() => {
    try {
      return localStorage.getItem('scum-sovereignty-coop-server') || window.location.origin;
    } catch {
      return window.location.origin;
    }
  });

  useEffect(() => {
    let address = serverAddress.trim();
    if (!/^wss?:\/\//i.test(address) && !/^https?:\/\//i.test(address)) {
      address = `http://${address}`;
    }
    let socketUrl: string;
    try {
      const parsed = new URL(address);
      const protocol = parsed.protocol === 'https:' || parsed.protocol === 'wss:' ? 'wss:' : 'ws:';
      socketUrl = `${protocol}//${parsed.host}${parsed.pathname.replace(/\/$/, '') || ''}`;
      if (!socketUrl.endsWith('/ws')) socketUrl = `${socketUrl.replace(/\/$/, '')}/ws`;
    } catch {
      setIsReady(false);
      setStatus('Enter a valid server address.');
      return;
    }

    setIsReady(false);
    setLobbyId(null);
    setPlayerId(null);
    setHostId(null);
    setPlayers([]);
    setServerInstanceId(null);
    setStatus(`Connecting to ${address}...`);
    const socket = new WebSocket(socketUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      setIsReady(true);
      setStatus('Connected. Create or join a lobby.');
    };
    socket.onclose = () => {
      setIsReady(false);
      setStatus('Disconnected from multiplayer server.');
    };
    socket.onerror = () => {
      setIsReady(false);
      setStatus(`Could not connect to ${address}. Check the address and server status.`);
    };
    socket.onmessage = (message) => {
      let data: any;
      try {
        data = JSON.parse(message.data);
      } catch {
        return;
      }

      if (data.type === 'room-created' || data.type === 'room-joined') {
        setServerInstanceId(data.serverInstanceId ?? null);
        setLobbyId(data.roomCode);
        setPlayerId(data.playerId);
        setHostId(data.players.find((player: RemotePlayer) => player.isHost)?.id ?? data.playerId);
        setPlayers(data.players);
        setStatus(data.type === 'room-created'
          ? 'Lobby created. Share the code with your ally.'
          : 'Connected. Choose your faction and starting force.');
      } else if (data.type === 'presence') {
        setPlayers(data.players);
        setHostId(data.players.find((player: RemotePlayer) => player.isHost)?.id ?? null);
      } else if (data.type === 'event') {
        onEventRef.current(data.event);
      } else if (data.type === 'error') {
        if (data.serverInstanceId) setServerInstanceId(data.serverInstanceId);
        setStatus(data.type === 'error' && data.message === 'Lobby not found'
          ? `Lobby not found on ${address} (server ${data.serverInstanceId ?? 'unknown'}). The lobby may be on another server process or its host disconnected/restarted.`
          : data.message);
      }
    };

    return () => socket.close();
  }, [serverAddress]);

  const setServerAddress = useCallback((address: string) => {
    const normalized = address.trim();
    setServerAddressState(normalized);
    try {
      localStorage.setItem('scum-sovereignty-coop-server', normalized);
    } catch {
      // The address remains active for this page session when storage is unavailable.
    }
  }, []);

  const createLobby = useCallback(() => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      setStatus('Multiplayer server is not connected.');
      return;
    }
    setStatus('Creating lobby...');
    socketRef.current.send(JSON.stringify({type: 'create'}));
  }, []);

  const joinLobby = useCallback((roomCode: string) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      setStatus('Multiplayer server is not connected.');
      return;
    }
    setStatus('Joining lobby...');
    socketRef.current.send(JSON.stringify({type: 'join', roomCode}));
  }, []);

  const sendEvent = useCallback((event: unknown) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return;
    socketRef.current.send(JSON.stringify({type: 'event', event}));
  }, []);

  return {
    isReady,
    lobbyId,
    playerId,
    hostId,
    players,
    status,
    serverInstanceId,
    serverAddress,
    setServerAddress,
    createLobby,
    joinLobby,
    sendEvent,
  };
}

const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_KEY = 'sb_publishable_LMxmfSdYNmRQ_TCw4Q-nGg_8yABPVZF';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const Network = {
  channel: null,
  roomCode: '',
  role: '',
  partnerOnline: false,
  onEventCallback: null,
  onPresenceCallback: null,

  connect(roomCode, role, onEvent, onPresence) {
    this.roomCode = roomCode;
    this.role = role;
    this.onEventCallback = onEvent;
    this.onPresenceCallback = onPresence;

    if (this.channel) {
      supabaseClient.removeChannel(this.channel);
    }

    // Vytvorenie izolovaného kanála pre konkrétnu miestnosť
    this.channel = supabaseClient.channel(`room_${roomCode}`, {
      config: {
        broadcast: { self: false },
        presence: { key: role }
      }
    });

    // Prijímanie herných udalostí (poloha, hackovanie, alarm)
    this.channel.on('broadcast', { event: 'game_msg' }, ({ payload }) => {
      if (this.onEventCallback) this.onEventCallback(payload);
    });

    // Sledovanie pripojenia/odpojenia spoluhráča (Presence)
    this.channel.on('presence', { event: 'sync' }, () => {
      const state = this.channel.presenceState();
      const partnerRole = this.role === 'AGENT' ? 'HACKER' : 'AGENT';
      this.partnerOnline = Boolean(state[partnerRole] && state[partnerRole].length > 0);
      if (this.onPresenceCallback) this.onPresenceCallback(this.partnerOnline);
    });

    this.channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await this.channel.track({ role: this.role, joined_at: Date.now() });
      }
    });
  },

  send(payload) {
    if (!this.channel) return;
    payload.sender = this.role;
    this.channel.send({
      type: 'broadcast',
      event: 'game_msg',
      payload: payload
    });
  }
};

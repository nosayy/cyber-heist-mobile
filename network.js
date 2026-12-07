const SUPABASE_URL = 'https://' + 'vusvhzhegwzurgsceebc.supabase.co';
const SUPABASE_KEY = 'sb_publishable_LMxmfSdYNmRQ_TCw4Q-nGg_8yABPVZF';

let supabaseClient = null;

function getSupabase() {
  if (!supabaseClient && window.supabase) {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return supabaseClient;
}

const Network = {
  channel: null,
  roomCode: '',
  role: '',
  partnerOnline: false,
  onEventCallback: null,
  onPresenceCallback: null,

  connect(roomCode, role, onEvent, onPresence) {
    const sb = getSupabase();
    if (!sb) {
      alert('Knižnica sa ešte načítava, klikni znova o sekundu.');
      return;
    }

    this.roomCode = roomCode;
    this.role = role;
    this.onEventCallback = onEvent;
    this.onPresenceCallback = onPresence;

    if (this.channel) {
      sb.removeChannel(this.channel);
    }

    this.channel = sb.channel(`room_${roomCode}`, {
      config: {
        broadcast: { self: false },
        presence: { key: role }
      }
    });

    this.channel.on('broadcast', { event: 'game_msg' }, ({ payload }) => {
      if (this.onEventCallback) this.onEventCallback(payload);
    });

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

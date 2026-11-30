import { CHAT_EMOTES, CHAT_INTERVAL_MS, CHAT_LIMIT, chatContent, type ChatContent, type ChatEmote } from '../net/roomWire';
import './pvpChat.css';

const emoteImage = (emote: ChatEmote) => {
  const image = document.createElement('img');
  image.src = `${import.meta.env.BASE_URL}art/emotes/${emote}.webp`;
  image.alt = CHAT_EMOTES[emote];
  image.draggable = false;
  return image;
};

function messageContent(content: ChatContent) {
  if (content.emote) return emoteImage(content.emote);
  const message = document.createElement('span');
  message.dir = 'auto';
  message.textContent = content.text;
  return message;
}

export class PvpChat {
  private readonly toggle: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly log: HTMLOListElement;
  private readonly input: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly preview: HTMLElement;
  private previewTimer?: ReturnType<typeof setTimeout>;
  private send: ((content: ChatContent) => boolean) | null = null;
  private launchButton: HTMLButtonElement | null = null;
  private unread = 0;
  private lastSent = -Infinity;

  constructor(stage: HTMLElement, private readonly onOpen: () => void) {
    this.toggle = document.createElement('button');
    this.toggle.type = 'button';
    this.toggle.textContent = 'Chat';
    this.toggle.id = 'pvp-chat-toggle';
    this.toggle.setAttribute('aria-controls', 'pvp-chat');
    stage.querySelector('#controls .fight-group')!.append(this.toggle);

    this.panel = document.createElement('section');
    this.panel.id = 'pvp-chat';
    this.panel.setAttribute('aria-labelledby', 'pvp-chat-title');
    this.panel.innerHTML = `
      <header><h2 id="pvp-chat-title">Match chat</h2><button type="button" aria-label="Close chat">×</button></header>
      <div class="pvp-chat-history">
        <p class="pvp-chat-empty">Say hi or send an emote.</p>
        <ol role="log" aria-label="Match messages" aria-relevant="additions"></ol>
      </div>
      <div class="pvp-emotes" role="group" aria-label="Send an emote"></div>
      <form>
        <input aria-label="Message" placeholder="Message" autocomplete="off" enterkeyhint="send" maxlength="${CHAT_LIMIT}">
        <button type="submit" class="primary">Send</button>
      </form>
      <p class="pvp-chat-status" role="status"></p>`;
    this.preview = document.createElement('aside');
    this.preview.id = 'pvp-chat-preview';
    this.preview.setAttribute('aria-live', 'polite');
    this.preview.setAttribute('aria-atomic', 'true');
    stage.append(this.preview, this.panel);
    this.log = this.panel.querySelector('ol')!;
    this.empty = this.panel.querySelector('.pvp-chat-empty')!;
    this.input = this.panel.querySelector('input')!;
    this.status = this.panel.querySelector('.pvp-chat-status')!;
    const emotes = this.panel.querySelector('.pvp-emotes')!;
    for (const emote of Object.keys(CHAT_EMOTES) as ChatEmote[]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = CHAT_EMOTES[emote];
      button.append(emoteImage(emote));
      button.onclick = () => { this.post({ emote }); };
      emotes.append(button);
    }
    this.toggle.onclick = () => this.togglePanel();
    this.panel.querySelector<HTMLButtonElement>('header button')!.onclick = () => this.close();
    this.panel.querySelector('form')!.onsubmit = (event) => {
      event.preventDefault();
      if (this.post({ text: this.input.value })) this.input.value = '';
    };
    this.input.oninput = () => { this.status.textContent = ''; };
    this.reset();
  }

  get open() { return !this.panel.hidden; }

  start(send: (content: ChatContent) => boolean) {
    this.send = send;
    this.toggle.hidden = false;
  }

  togglePanel(button = this.toggle) {
    if (this.open) return this.close();
    if (!this.send) return;
    this.launchButton = button;
    this.panel.hidden = false;
    this.clearPreview();
    this.unread = 0;
    this.updateToggle();
    this.onOpen();
    this.scrollToEnd();
    if (matchMedia('(pointer: coarse)').matches) this.panel.querySelector('button')!.focus({ preventScroll: true });
    else this.input.focus({ preventScroll: true });
  }

  close(restoreFocus = true) {
    if (this.open && this.panel.contains(document.activeElement) && restoreFocus) this.launchButton?.focus({ preventScroll: true });
    this.launchButton = null;
    this.panel.hidden = true;
    this.updateToggle();
  }

  reset() {
    this.send = null;
    this.clearPreview();
    this.close(false);
    this.toggle.hidden = true;
    this.unread = 0;
    this.lastSent = -Infinity;
    this.input.value = '';
    this.status.textContent = '';
    this.log.replaceChildren();
    this.empty.hidden = false;
    this.updateToggle();
  }

  receive(name: string, content: ChatContent, own: boolean) {
    if (!this.send) return;
    const history = this.log.parentElement!;
    const stickToEnd = history.scrollHeight - history.scrollTop - history.clientHeight < 30;
    const row = document.createElement('li');
    const sender = document.createElement('strong');
    sender.dir = 'auto';
    sender.textContent = own ? 'You' : name;
    row.append(sender, messageContent(content));
    this.empty.hidden = true;
    this.log.append(row);
    if (this.log.children.length > 40) this.log.firstElementChild?.remove();
    if (own || stickToEnd) this.scrollToEnd();
    if (!this.open && !own) {
      this.unread++;
      this.updateToggle();
      this.showPreview(name, content);
    }
  }

  private showPreview(name: string, content: ChatContent) {
    const sender = document.createElement('strong');
    sender.dir = 'auto';
    sender.textContent = name;
    clearTimeout(this.previewTimer);
    this.preview.replaceChildren(sender, messageContent(content));
    this.previewTimer = setTimeout(() => this.clearPreview(), 4200);
  }

  private clearPreview() {
    clearTimeout(this.previewTimer);
    this.preview.replaceChildren();
  }

  private post(value: ChatContent) {
    const content = chatContent(value);
    if (!content) {
      this.status.textContent = 'Enter a message first.';
      return false;
    }
    const now = performance.now();
    // The client interval includes a small margin for delivery jitter.
    if (now - this.lastSent < CHAT_INTERVAL_MS + 150) {
      this.status.textContent = 'Wait a moment before sending again.';
      return false;
    }
    if (!this.send?.(content)) {
      this.status.textContent = 'Chat is disconnected. Try again in a moment.';
      return false;
    }
    this.status.textContent = '';
    this.lastSent = now;
    return true;
  }

  private scrollToEnd() {
    const history = this.log.parentElement!;
    history.scrollTop = history.scrollHeight;
  }

  private updateToggle() {
    this.toggle.setAttribute('aria-expanded', String(this.open));
    this.toggle.textContent = this.unread ? `Chat (${Math.min(99, this.unread)}${this.unread > 99 ? '+' : ''})` : 'Chat';
  }
}

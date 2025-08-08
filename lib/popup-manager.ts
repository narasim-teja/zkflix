export class PopupManager {
  private popup: Window | null = null;
  private checkInterval: NodeJS.Timeout | null = null;
  private onCloseCallback?: () => void;
  private onMessageCallback?: (data: any) => void;

  constructor() {
    // Listen for messages from popup
    window.addEventListener('message', this.handleMessage);
  }

  private handleMessage = (event: MessageEvent) => {
    // Only accept messages from our popup
    if (event.source === this.popup) {
      console.log('[PopupManager] Received message:', event.data);
      
      if (this.onMessageCallback) {
        this.onMessageCallback(event.data);
      }
      
      // Handle specific message types
      if (event.data.type === 'NETFLIX_LOADED') {
        console.log('[PopupManager] Netflix loaded successfully in popup');
      }
    }
  };

  open(url: string, options?: {
    width?: number;
    height?: number;
    onClose?: () => void;
    onMessage?: (data: any) => void;
  }) {
    const {
      width = 1400,
      height = 800,
      onClose,
      onMessage
    } = options || {};

    this.onCloseCallback = onClose;
    this.onMessageCallback = onMessage;

    // Close existing popup if any
    this.close();

    // Calculate center position
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;

    // Open popup
    this.popup = window.open(
      url,
      'zkflix_netflix',
      `width=${width},height=${height},left=${left},top=${top},` +
      'toolbar=no,location=yes,directories=no,status=yes,menubar=no,scrollbars=yes,resizable=yes'
    );

    if (!this.popup) {
      throw new Error('Popup blocked');
    }

    // Start monitoring
    this.startMonitoring();

    return this.popup;
  }

  private startMonitoring() {
    this.checkInterval = setInterval(() => {
      if (this.popup && this.popup.closed) {
        this.handleClose();
      }
    }, 1000);
  }

  private handleClose() {
    console.log('[PopupManager] Popup closed');
    
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }

    this.popup = null;

    if (this.onCloseCallback) {
      this.onCloseCallback();
    }
  }

  close() {
    if (this.popup && !this.popup.closed) {
      this.popup.close();
    }
    this.handleClose();
  }

  focus() {
    if (this.popup && !this.popup.closed) {
      this.popup.focus();
    }
  }

  isOpen() {
    return this.popup !== null && !this.popup.closed;
  }

  sendMessage(data: any) {
    if (this.popup && !this.popup.closed) {
      this.popup.postMessage(data, '*');
    }
  }

  destroy() {
    this.close();
    window.removeEventListener('message', this.handleMessage);
  }
}
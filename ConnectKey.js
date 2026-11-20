/**
 * The connect key is NOT in the source. Each browser stores it once, either by
 * opening the page with #key=<key> (the fragment never leaves the browser) or by
 * typing it into the form. See .connect-key locally / the CloudFormation stack.
 */
class ConnectKey {

    static STORAGE_KEY = 'starlinkPingConnectKey';

    // Fallback for browsers where localStorage throws (eg some private modes)
    static memoryKey = null;

    static get() {

        // Take #key=... from the URL, save it, and remove it from the address bar
        const match = location.hash.match(/(?:^#|&)key=([^&]+)/);
        if (match) {
            ConnectKey.set(decodeURIComponent(match[1]));
            history.replaceState(null, '', location.pathname + location.search);
        }

        let key = ConnectKey.memoryKey;
        try {
            key = localStorage.getItem(ConnectKey.STORAGE_KEY) || key;
        } catch (e) {
            // Storage unavailable
        }

        if (!key) {
            ConnectKey.showForm();
        }

        return key;
    }

    static set(key) {
        ConnectKey.memoryKey = key;
        try {
            localStorage.setItem(ConnectKey.STORAGE_KEY, key);
        } catch (e) {
            // Storage unavailable: memoryKey covers this page load
        }
    }

    static clear() {
        ConnectKey.memoryKey = null;
        try {
            localStorage.removeItem(ConnectKey.STORAGE_KEY);
        } catch (e) {
            // Storage unavailable
        }
    }

    static showForm() {
        const form = document.getElementById('key-form');
        if (!form) {
            return;
        }

        form.hidden = false;
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const key = form.elements.key.value.trim();
            if (key) {
                // Reload via #key= so it also works where localStorage is unavailable
                location.hash = 'key=' + encodeURIComponent(key);
                location.reload();
            }
        });
        form.elements.key.focus();
    }

    static wireChangeKeyButton() {
        document.getElementById('change-key')?.addEventListener('click', () => {
            ConnectKey.clear();
            location.reload();
        });
    }
}

ConnectKey.wireChangeKeyButton();

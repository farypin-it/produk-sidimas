/* ============================================================
   INISIALISASI DATABASE HYBRID (SQLITE VIA IPC | DEXIE)
   ============================================================
   - Mode Desktop (Electron): database SQLite dikelola di Main
     Process. Renderer berkomunikasi via window.sidimas (IPC).
   - Mode Online (Browser): menggunakan Dexie.js (IndexedDB).
   ============================================================ */
let localDB;
var isElectron = typeof window.sidimas !== 'undefined';

if (isElectron) {
    // --------------------------------------------------------
    //  MODE OFFLINE (DESKTOP) — SQLite via IPC
    //  Setiap method memanggil window.sidimas.* yang sudah
    //  di-expose oleh preload.js melalui contextBridge.
    //  Tidak ada require(), tidak ada akses Node.js langsung.
    // --------------------------------------------------------

    class IPCTableWrapper {
        constructor(tableName) {
            this.tableName = tableName;
        }
        async toArray() {
            return window.sidimas.dbGetAll(this.tableName);
        }
        async clear() {
            return window.sidimas.dbClear(this.tableName);
        }
        async put(obj) {
            return window.sidimas.dbPut(this.tableName, obj);
        }
        async bulkAdd(arr) { return this.bulkPut(arr); }
        async bulkPut(arr) {
            return window.sidimas.dbBulkPut(this.tableName, arr);
        }
        async update(id, updates) {
            return window.sidimas.dbUpdate(this.tableName, id, updates);
        }
        async delete(id) {
            return window.sidimas.dbDelete(this.tableName, id);
        }
        where(field) {
            return {
                equals: (value) => ({
                    toArray: async () => window.sidimas.dbWhere(this.tableName, field, value)
                })
            };
        }
    }

    localDB = {
        suratMasuk: new IPCTableWrapper('suratMasuk'),
        suratKeluar: new IPCTableWrapper('suratKeluar'),
        antrianSync: new IPCTableWrapper('antrianSync'),
        kodeCustom: new IPCTableWrapper('kodeCustom'),
        suratEksternal: new IPCTableWrapper('suratEksternal'),
        kendaliSurat: new IPCTableWrapper('kendaliSurat'),
        appSettings: new IPCTableWrapper('appSettings'),
        pegawai: new IPCTableWrapper('pegawai'),
        siswa: new IPCTableWrapper('siswa')
    };

} else {
    // --------------------------------------------------------
    //  MODE ONLINE (WEB BROWSER) — Dexie.js (IndexedDB)
    // --------------------------------------------------------
    let dbName = "SiDiMAS_DB";
    const urlParams = new URLSearchParams(window.location.search);
    let urlTenantId = (urlParams.get('id') || urlParams.get('tenant') || '').trim();
    if (!urlTenantId && !urlParams.get('exec') && typeof localStorage !== 'undefined') {
        const savedTenantSlug = (localStorage.getItem('sidimas_active_tenant') || '').trim();
        if (savedTenantSlug) urlTenantId = savedTenantSlug;
    }
    if (urlTenantId) {
        dbName = "SiDiMAS_DB_" + urlTenantId.toLowerCase();
    } else if (urlParams.get('exec') && typeof localStorage !== 'undefined') {
        const execSlug = String(urlParams.get('exec')).replace(/[^a-zA-Z0-9]/g, '').slice(-20);
        if (execSlug) dbName = "SiDiMAS_DB_exec_" + execSlug;
    }
    localDB = new Dexie(dbName);
    localDB.version(1).stores({
        suratMasuk: "id, tglTerima, pengirim, tglSurat, noSurat, perihal, ditujukan, uraian, keterangan, fileUrl, waktuInput, pembuat, sync_status, fileInfoRaw",
        suratKeluar: "id, tglSurat, klasifikasi, noSurat, perihal, tujuan, uraian, keterangan, fileUrl, waktuInput, pembuat, sync_status, fileInfoRaw",
        antrianSync: "++id, action, payload, status"
    });
    localDB.version(2).stores({
        kodeCustom: "id, kode, uraian"
    });
    localDB.version(3).stores({
        suratEksternal: "id, namaPengirim, emailPengirim, noHpPengirim, lembagaPengirim, noSurat, sifatSurat, halSurat, tujuanSurat, tglSurat, keterangan, fileInfoRaw, status, waktuInput, sync_status"
    });
    localDB.version(4).stores({ antrianSync: '++id, action, payload, status' });
    localDB.version(5).stores({ appSettings: 'id, data' });
    localDB.version(6).stores({
        pegawai: '++id, nama, nip, pangkatGol, jabatan, status',
        siswa: '++id, nama, nipd, nisn, tmptLahir, tglLahir, jk, namaAyah, namaIbu, kelas'
    });
    localDB.version(7).stores({
        kendaliSurat: 'id, tglSurat, jenisSurat, noSurat, perihal, tujuan, pembuat, status, waktuInput, sync_status'
    });
}

/* ============================================================
   API URL & JEMBATAN KE GOOGLE APPS SCRIPT (SINKRONISASI)
   ============================================================ */
const DAFTAR_BACKEND = (typeof SIDIMAS_BACKENDS !== 'undefined') ? SIDIMAS_BACKENDS : {
    "sman15tebo": "https://script.google.com/macros/s/AKfycbwJpjZ_xRTynOB2ykdsqX2iIPI-hrmlU9t0uXSCzp6FmkYuhKd1uq-fuR7PhAVaiVSh/exec",
    "smkn1kotaternate": "https://script.google.com/macros/s/AKfycbxddAtlObJhDVB-BxvKkYL57l0GVIuet7NrOk4ntHJ5QFlBd1lfI3Id7U4Y-BDBPkZ8/exec",
    "sman9kotajambi": "https://script.google.com/macros/s/AKfycbxmPTx0HEcMsI8HgLpinqAB3qssHdHN5iMSWf65IKVjlgfc8ALjae1nBa0tH_86itPL/exec",
    "sman6tanjungjabungbarat": "https://script.google.com/macros/s/AKfycbyNL52z0dwddDudr8QdkJCFiHV2F1bnHt7OmjaleNZn5O_-uFyzQXI1VuokMWe4POsl/exec",
    "smkn4tebo": "https://script.google.com/macros/s/AKfycbxyRNEKY5i5VWlIHOjOYTfCr6hWaFv6StCOUnwSU76BPHxGcAWoh-05AcARMHSN0-M/exec",
    "sekolahdigital": "https://script.google.com/macros/s/AKfycbyyN0Uf26UjkIeOeWEv8GqfhWev7iP1T0WtjQfgY1RXR_AGkqiAdRdkoVKf9lrcECF_2A/exec"
};

function isLegacyEndpointUrl(url) {
    if (!url) return false;
    if (typeof isDeprecatedGasUrl === 'function' && isDeprecatedGasUrl(url)) return true;
    return String(url).includes('AKfycbx-QE31idTvmhqH9FkDY2eqqA1Mpkwpo2nsAdS5yvTrmuXjmrNhTwz9Rc6v0eeFxkA');
}

function getFallbackGasUrl() {
    let url = "";
    const customOverride = (typeof localStorage !== 'undefined') ? localStorage.getItem('sidimas_api_url_custom') : "";
    if (customOverride && /^https?:\/\//i.test(customOverride.trim()) && !isLegacyEndpointUrl(customOverride)) {
        url = customOverride.trim();
    }
    if (!url && typeof window !== 'undefined' && window.APP_CONFIG) {
        const candidate = window.APP_CONFIG.linkExec || window.APP_CONFIG.gasUrl || window.APP_CONFIG.EXEC_LINK || "";
        if (candidate && !isLegacyEndpointUrl(candidate)) url = candidate;
    }
    if (!url && typeof APP_CONFIG !== 'undefined') {
        const candidate = APP_CONFIG.linkExec || APP_CONFIG.gasUrl || APP_CONFIG.EXEC_LINK || "";
        if (candidate && !isLegacyEndpointUrl(candidate)) url = candidate;
    }
    if (!url && typeof localStorage !== 'undefined') {
        const candidate = localStorage.getItem('sidimas_api_url') || "";
        if (candidate && !isLegacyEndpointUrl(candidate)) url = candidate;
    }
    if (!url || !/^https?:\/\/.+/i.test(url.trim()) || isLegacyEndpointUrl(url)) {
        url = DAFTAR_BACKEND["sman15tebo"];
    }
    return url.trim();
}
window.getFallbackGasUrl = getFallbackGasUrl;

let API_URL = isElectron
    ? getFallbackGasUrl()
    : (localStorage.getItem('sidimas_api_url') || getFallbackGasUrl());
if (isLegacyEndpointUrl(API_URL)) {
    API_URL = getFallbackGasUrl();
    localStorage.setItem('sidimas_api_url', API_URL);
}

function isAppOnline() {
    // Mode Desktop / File lokal = selalu offline dari spreadsheet
    const isBrowserDomain = !isElectron && window.location.protocol.startsWith('http');
    return Boolean(isBrowserDomain && navigator.onLine && API_URL && API_URL.trim() !== '');
}
window.isAppOnline = isAppOnline;
window.isOnlineMode = isAppOnline;

async function apiCall(actionName, payloadData = {}) {
    if (!API_URL) API_URL = getFallbackGasUrl();
    try {
        if (isElectron) {
            // Di Electron: lewat IPC proxy (main process) → menghindari CORS
            return await window.sidimas.proxyGas(API_URL, { action: actionName, payload: payloadData });
        } else {
            // Di Browser: langsung fetch ke GAS
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({ action: actionName, payload: payloadData }),
                redirect: 'follow'
            });
            const rawText = await response.text();
            // Validasi: GAS yg belum di-deploy ulang akan merespons teks doGet, bukan JSON
            if (!rawText || rawText.trim().startsWith('API SiDiMAS') || rawText.trim().startsWith('<!DOCTYPE')) {
                throw new Error('GAS_NOT_DEPLOYED: Server merespons dengan teks bukan JSON. Pastikan kode.gs sudah dipaste ulang dan di-Deploy (New Version) dengan akses "Anyone".');
            }
            try {
                return JSON.parse(rawText);
            } catch (parseErr) {
                console.error('[SiDiMAS] Respons bukan JSON:', rawText.substring(0, 200));
                throw new Error('Respons server tidak valid. Cek kode.gs dan deployment GAS.');
            }
        }
    } catch (e) { console.error("Koneksi API Gagal:", e); throw e; }
}

function normalizeTenantUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
}

function handleTenantSwitchIsolation(newApiUrl, newTenantSlug) {
    try {
        const prevApiUrl = normalizeTenantUrl(localStorage.getItem('sidimas_api_url'));
        const nextApiUrl = normalizeTenantUrl(newApiUrl);
        const prevTenant = (localStorage.getItem('sidimas_active_tenant') || '').trim().toLowerCase();
        const nextTenant = String(newTenantSlug || '').trim().toLowerCase();

        const endpointChanged = Boolean(prevApiUrl && nextApiUrl && prevApiUrl !== nextApiUrl);
        const tenantChanged = Boolean(prevTenant && nextTenant && prevTenant !== nextTenant);
        if (endpointChanged || tenantChanged) {
            localStorage.removeItem('sidimas_user');
            localStorage.removeItem('sidimas_role');
            localStorage.removeItem('sidimas_nama');
            localStorage.removeItem('sidimas_cache_ts');
            localStorage.removeItem('sidimas_kendali_surat');
            localStorage.removeItem('dasar_hukum_sidimas');
            localStorage.removeItem('dasar_hukum_customized');
            localStorage.removeItem('sidimas_sop_pdf_url');
            localStorage.removeItem('sidimas_sop_pdf_meta');
            localStorage.removeItem('sidimas_sop_pdf_data');

            const targetCacheKey = `sidimas_settings_cache_${encodeURIComponent(newApiUrl || '')}`;
            const cachedForTarget = localStorage.getItem(targetCacheKey);
            if (cachedForTarget) {
                localStorage.setItem('sidimas_settings', cachedForTarget);
            } else {
                localStorage.removeItem('sidimas_settings');
            }
        }
    } catch (_) { }
}

function initTenantRouting() {
    window._sidimasRouteLocked = false;
    if (isElectron) {
        if (!API_URL || API_URL.trim() === "") {
            API_URL = getFallbackGasUrl();
            localStorage.setItem('sidimas_api_url', API_URL);
        }
        return true;
    }
    // Mode Online Browser (Multi-tenant)
    const urlParams = new URLSearchParams(window.location.search);

    // 1. Prioritas Utama: Parameter langsung di URL (?exec=...)
    const paramExec = urlParams.get('exec');
    if (paramExec && paramExec.startsWith('http')) {
        handleTenantSwitchIsolation(paramExec, '');
        API_URL = paramExec.trim();
        window._sidimasRouteLocked = true;
        localStorage.setItem('sidimas_api_url', API_URL);
        localStorage.removeItem('sidimas_active_tenant');
        return true;
    }

    // 2. Berdasarkan Parameter Kode Tenant (?id=... atau ?tenant=...)
    const paramTenant = (urlParams.get('id') || urlParams.get('tenant') || '').trim();
    if (paramTenant) {
        const cleanTenant = paramTenant.toLowerCase();
        if (DAFTAR_BACKEND[cleanTenant]) {
            const targetUrl = DAFTAR_BACKEND[cleanTenant];
            handleTenantSwitchIsolation(targetUrl, cleanTenant);
            API_URL = targetUrl;
            window._sidimasRouteLocked = true;
            localStorage.setItem('sidimas_api_url', API_URL);
            localStorage.setItem('sidimas_active_tenant', cleanTenant);
        } else {
            // Jika tenant tidak terdaftar tapi sudah ada API_URL valid non-legacy tersimpan, tetap izinkan
            let savedUrl = localStorage.getItem('sidimas_api_url');
            if (savedUrl && isLegacyEndpointUrl(savedUrl)) savedUrl = '';
            if (savedUrl && savedUrl.startsWith('http')) {
                API_URL = savedUrl;
            } else {
                showInvalidTenantError();
                return false;
            }
        }
        return true;
    }

    // 3. Link Exec yang Tersimpan di Pengaturan (upgrade otomatis jika memakai URL lama yg tidak aktif)
    let savedApiUrl = localStorage.getItem('sidimas_api_url');
    if (savedApiUrl && isLegacyEndpointUrl(savedApiUrl)) {
        const savedTenantSlug = (localStorage.getItem('sidimas_active_tenant') || '').trim().toLowerCase();
        savedApiUrl = (savedTenantSlug && DAFTAR_BACKEND[savedTenantSlug]) ? DAFTAR_BACKEND[savedTenantSlug] : getFallbackGasUrl();
        localStorage.setItem('sidimas_api_url', savedApiUrl);
    }
    if (savedApiUrl && savedApiUrl.startsWith('http')) {
        API_URL = savedApiUrl;
        return true;
    }

    // 4. Deteksi dari Tenant / Nama Sekolah yang Tersimpan
    const savedTenant = (localStorage.getItem('sidimas_active_tenant') || '').trim().toLowerCase();
    if (savedTenant && DAFTAR_BACKEND[savedTenant]) {
        API_URL = DAFTAR_BACKEND[savedTenant];
        localStorage.setItem('sidimas_api_url', API_URL);
        return true;
    }

    try {
        const sidimasSettings = JSON.parse(localStorage.getItem('sidimas_settings') || '{}');
        const schoolName = sidimasSettings.nama_sekolah || sidimasSettings.nama_instansi || '';
        if (schoolName) {
            const slug = schoolName.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (DAFTAR_BACKEND[slug]) {
                API_URL = DAFTAR_BACKEND[slug];
                localStorage.setItem('sidimas_api_url', API_URL);
                localStorage.setItem('sidimas_active_tenant', slug);
                return true;
            }
        }
    } catch (e) { }

    // 5. Fallback ke URL Backend default
    API_URL = getFallbackGasUrl();
    localStorage.setItem('sidimas_api_url', API_URL);
    return true;
}

function showInvalidTenantError() {
    $('#view-login').html('<div class="text-center text-white" style="width:100%;"><h3 class="fw-bold">Akses Ditolak</h3><p>Link aplikasi tidak valid atau ID Instansi tidak ditemukan.</p></div>');
}

// Service Worker: Hanya registrasi di Web Browser via HTTP/HTTPS (GitHub Pages)
if (!isElectron && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(err => console.log('SW offline:', err));
    });
} else if (isElectron && 'serviceWorker' in navigator) {
    // Pastikan tidak ada Service Worker yang aktif di Electron
    navigator.serviceWorker.getRegistrations().then(regs => {
        for (let reg of regs) reg.unregister();
    }).catch(() => { });
}

let dbMasuk = [];
let dbKeluar = [];

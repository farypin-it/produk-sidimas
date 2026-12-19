/* ============================================================
   SiDiMAS HYBRID — Shared Multi-Tenant Routing Configuration
   Dipakai bersama oleh aplikasi utama (db-bridge.js) & portal
   verifikasi TTE (verifikasi.html).
   ============================================================ */
(function (globalScope) {
    const SIDIMAS_BACKENDS = {
        "sman15tebo": "https://script.google.com/macros/s/AKfycbwJpjZ_xRTynOB2ykdsqX2iIPI-hrmlU9t0uXSCzp6FmkYuhKd1uq-fuR7PhAVaiVSh/exec",
        "smkn1kotaternate": "https://script.google.com/macros/s/AKfycbxddAtlObJhDVB-BxvKkYL57l0GVIuet7NrOk4ntHJ5QFlBd1lfI3Id7U4Y-BDBPkZ8/exec",
        "sman9kotajambi": "https://script.google.com/macros/s/AKfycbxmPTx0HEcMsI8HgLpinqAB3qssHdHN5iMSWf65IKVjlgfc8ALjae1nBa0tH_86itPL/exec",
        "sman6tanjungjabungbarat": "https://script.google.com/macros/s/AKfycbyNL52z0dwddDudr8QdkJCFiHV2F1bnHt7OmjaleNZn5O_-uFyzQXI1VuokMWe4POsl/exec",
        "smkn4tebo": "https://script.google.com/macros/s/AKfycbxyRNEKY5i5VWlIHOjOYTfCr6hWaFv6StCOUnwSU76BPHxGcAWoh-05AcARMHSN0-M/exec",
        "sekolahdigital": "https://script.google.com/macros/s/AKfycbyyN0Uf26UjkIeOeWEv8GqfhWev7iP1T0WtjQfgY1RXR_AGkqiAdRdkoVKf9lrcECF_2A/exec"
    };

    const SIDIMAS_DEPRECATED_URLS = [
        "AKfycbx-QE31idTvmhqH9FkDY2eqqA1Mpkwpo2nsAdS5yvTrmuXjmrNhTwz9Rc6v0eeFxkA",
        "AKfycbwcxgQbZyfy37oeGnxQiUgAJUt6WVdmNHJI50ZJDfMAJEOV_6v4kasgXbjMqqfyR84",
        "AKfycbwLvskE5mzIqwp7Za0LF0e38KHbGbqimhIlq2dEOyozf6Fhf8o0FPBqk0x2fvKTh8ge",
        "AKfycbyXS4LysA6jlO1w15Wvgh2Q57PmyM3pg2yLxZlsFQhfXxDfsaAsG5mQvVr9VzV_21IE",
        "AKfycbysVuW9crRjHAaARjFWFwHnV4qXzrLpxoLt4dsZAhotPqn5_AMR3CM0CBsRq9N1oNA",
        "AKfycbzTUtNRp-hSeST6e0zgiEyi4BO7c-3YHPILalIai9b2ncvd0hyg4ArY10F07FOVoDm0",
        "AKfycbxiZbjXvvHrXhbj1NU-QXmdziMQ4MFCX4yx6vLjh-vQU1cXY5JHu3LB9k1aAxMnU3w"
    ];

    const SIDIMAS_DEFAULT_TENANT = "sman15tebo";

    function isDeprecatedGasUrl(url) {
        const clean = String(url || '').trim();
        if (!clean) return false;
        return SIDIMAS_DEPRECATED_URLS.some(id => clean.includes(id));
    }

    function normalizeExecUrl(url) {
        return String(url || '').trim().replace(/\/+$/, '');
    }

    function detectTenantSlug(apiUrl, settings) {
        const cleanApi = normalizeExecUrl(apiUrl);
        if (cleanApi) {
            for (const [slug, endpoint] of Object.entries(SIDIMAS_BACKENDS)) {
                if (normalizeExecUrl(endpoint) === cleanApi) return slug;
            }
        }
        try {
            if (typeof URLSearchParams !== 'undefined' && globalScope.location && globalScope.location.search) {
                const p = new URLSearchParams(globalScope.location.search);
                const paramTenant = (p.get('tenant') || p.get('id') || '').trim().toLowerCase();
                if (paramTenant && SIDIMAS_BACKENDS[paramTenant]) return paramTenant;
            }
        } catch (_) { }
        try {
            if (typeof localStorage !== 'undefined') {
                const saved = (localStorage.getItem('sidimas_active_tenant') || '').trim().toLowerCase();
                if (saved && SIDIMAS_BACKENDS[saved]) return saved;
            }
        } catch (_) { }
        if (settings && (settings.nama_sekolah || settings.nama_instansi)) {
            const schoolSlug = String(settings.nama_sekolah || settings.nama_instansi).toLowerCase().replace(/[^a-z0-9]/g, '');
            if (SIDIMAS_BACKENDS[schoolSlug]) return schoolSlug;
        }
        return '';
    }

    function resolveBackendByTenantOrExec(tenantSlug, execUrl) {
        const cleanTenant = String(tenantSlug || '').trim().toLowerCase();
        if (cleanTenant && SIDIMAS_BACKENDS[cleanTenant]) {
            return { url: SIDIMAS_BACKENDS[cleanTenant], tenant: cleanTenant, registered: true };
        }
        const cleanExec = String(execUrl || '').trim();
        if (/^https:\/\/script\.google\.com\/.+/i.test(cleanExec)) {
            return { url: cleanExec, tenant: cleanTenant || 'custom', registered: false };
        }
        return { url: '', tenant: cleanTenant, registered: false };
    }

    function getDefaultVerifyPortalBase(settings) {
        const candidate = (settings && settings.verify_base_url) ||
            (typeof localStorage !== 'undefined' ? localStorage.getItem('sidimas_verify_base_url') : '') ||
            '';
        if (/^https?:\/\/.+/i.test(candidate.trim())) {
            return candidate.trim().split('?')[0];
        }
        try {
            if (globalScope.location && /^https?:$/i.test(globalScope.location.protocol)) {
                const hrefNoQuery = globalScope.location.href.split('?')[0].split('#')[0];
                const dir = hrefNoQuery.endsWith('/') ? hrefNoQuery : hrefNoQuery.replace(/\/[^\/]*$/, '/');
                return dir + 'verifikasi.html';
            }
        } catch (_) { }
        return 'verifikasi.html';
    }

    function buildVerifyPortalUrl(recordId, settings, apiUrl, tteHash, customBaseUrl) {
        const base = (customBaseUrl && /^https?:\/\/.+/i.test(customBaseUrl.trim()))
            ? customBaseUrl.trim().split('?')[0]
            : getDefaultVerifyPortalBase(settings);

        const slug = detectTenantSlug(apiUrl, settings);
        const params = [];
        if (slug) {
            params.push('tenant=' + encodeURIComponent(slug));
        } else if (apiUrl && /^https:\/\/script\.google\.com\/.+/i.test(String(apiUrl).trim())) {
            params.push('exec=' + encodeURIComponent(String(apiUrl).trim()));
        } else {
            params.push('tenant=' + encodeURIComponent(SIDIMAS_DEFAULT_TENANT));
        }
        params.push('id=' + encodeURIComponent(String(recordId || '')));
        if (tteHash) {
            params.push('h=' + encodeURIComponent(String(tteHash).slice(0, 16)));
        }
        const sep = base.includes('?') ? '&' : '?';
        return base + sep + params.join('&');
    }

    globalScope.SIDIMAS_BACKENDS = SIDIMAS_BACKENDS;
    globalScope.SIDIMAS_DEFAULT_TENANT = SIDIMAS_DEFAULT_TENANT;
    globalScope.isDeprecatedGasUrl = isDeprecatedGasUrl;
    globalScope.detectTenantSlug = detectTenantSlug;
    globalScope.resolveBackendByTenantOrExec = resolveBackendByTenantOrExec;
    globalScope.getDefaultVerifyPortalBase = getDefaultVerifyPortalBase;
    globalScope.buildVerifyPortalUrl = buildVerifyPortalUrl;
})(typeof window !== 'undefined' ? window : globalThis);

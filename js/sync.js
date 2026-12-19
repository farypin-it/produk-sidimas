/* --- FUNGSI SINKRONISASI KE CLOUD --- */
function parseQueuePayload(payload) {
    if (typeof payload !== 'string') return payload || {};
    try { return JSON.parse(payload); } catch (e) { return {}; }
}

async function getProtectedIds(records, actionNames, keyName = 'id') {
    const protectedIds = new Set(records.filter(row => row.sync_status === 'pending').map(row => String(row.id)));
    const queue = await localDB.antrianSync.where('status').equals('pending').toArray();
    for (const item of queue) {
        if (!actionNames.includes(item.action)) continue;
        const payload = parseQueuePayload(item.payload);
        if (payload[keyName] !== undefined) protectedIds.add(String(payload[keyName]));
    }
    return protectedIds;
}

async function mergePulledRows(tableName, rows, protectedIds = new Set(), reconcileDeletions = false) {
    if (!Array.isArray(rows) || !localDB[tableName]) return;
    const localRows = await localDB[tableName].toArray();
    const localRowsById = new Map(localRows.map(row => [String(row.id), row]));
    const pulledIdSet = new Set();

    for (const row of rows) {
        if (!row || row.id === undefined || row.id === null || row.id === '') continue;
        const sid = String(row.id);

        if (tableName === 'kendaliSurat' && row.status === 'diagendakan') {
            if (!protectedIds.has(sid) && localRowsById.has(sid)) {
                try { await localDB[tableName].delete(localRowsById.get(sid).id); } catch (_) { }
            }
            continue;
        }

        pulledIdSet.add(sid);
        if (!protectedIds.has(sid)) {
            const localRow = localRowsById.get(sid);
            const localFileUrl = localRow && typeof localRow.fileUrl === 'string' && localRow.fileUrl.startsWith('data:')
                ? localRow.fileUrl
                : null;
            const localFileInfo = localRow && localRow.fileInfoRaw && localRow.fileInfoRaw.data
                ? localRow.fileInfoRaw
                : null;
            const extraKendali = (tableName === 'kendaliSurat' && localRow && (!row.dataObj || Object.keys(row.dataObj).length === 0) && localRow.dataObj && Object.keys(localRow.dataObj).length > 0)
                ? { dataObj: localRow.dataObj }
                : {};
            await localDB[tableName].put({
                ...row,
                ...extraKendali,
                ...(localFileUrl ? { fileUrl: localFileUrl } : {}),
                ...(localFileInfo ? { fileInfoRaw: localFileInfo } : {})
            });
        }
    }

    if (reconcileDeletions) {
        for (const localRow of localRows) {
            if (!localRow || localRow.id === undefined || localRow.id === null) continue;
            const sid = String(localRow.id);
            if (!pulledIdSet.has(sid) && !protectedIds.has(sid) && localRow.sync_status !== 'pending') {
                try { await localDB[tableName].delete(localRow.id); } catch (_) { }
            }
        }
    }
}

async function applySyncResponse(res, pendingMasuk = [], pendingKeluar = [], pendingQueue = [], pendingKendali = []) {
    if (!res || res.success !== true) throw new Error(res && res.message || 'Respons sinkronisasi tidak valid.');

    const queueResults = Array.isArray(res.queueResults) ? res.queueResults : [];
    const queueResultById = new Map(queueResults.map(item => [String(item.id), item]));
    for (const item of pendingQueue) {
        const result = queueResultById.get(String(item.id));
        if (result && result.success === true) await localDB.antrianSync.delete(item.id);
    }

    const masukResults = new Map((res.masukResults || []).map(item => [String(item.id), item]));
    for (const record of pendingMasuk) {
        const result = masukResults.get(String(record.id));
        if (result && result.success === true) {
            const updates = { sync_status: 'synced' };
            if (!isElectron && result.fileUrl && result.fileUrl !== '-') updates.fileUrl = result.fileUrl;
            await localDB.suratMasuk.update(record.id, updates);
        }
    }

    const keluarResults = new Map((res.keluarResults || []).map(item => [String(item.id), item]));
    for (const record of pendingKeluar) {
        const result = keluarResults.get(String(record.id));
        if (result && result.success === true) {
            const updates = { sync_status: 'synced' };
            if (!isElectron && result.fileUrl && result.fileUrl !== '-') updates.fileUrl = result.fileUrl;
            await localDB.suratKeluar.update(record.id, updates);
        }
    }

    const kendaliResults = new Map((res.kendaliResults || []).map(item => [String(item.id), item]));
    for (const record of pendingKendali) {
        const result = kendaliResults.get(String(record.id));
        if (result && result.success === true) {
            const updates = { sync_status: 'synced' };
            if (!isElectron && result.fileUrl && result.fileUrl !== '-') updates.fileUrl = result.fileUrl;
            try { await localDB.kendaliSurat.update(record.id, updates); } catch (_) { }
        }
    }

    const canReconcile = !res.pullWarning && !res.verifiedAfterLostResponse;
    const masukLocal = await localDB.suratMasuk.toArray();
    const keluarLocal = await localDB.suratKeluar.toArray();
    const masukProtected = await getProtectedIds(masukLocal, ['simpanData', 'deleteSurat'], 'id');
    const keluarProtected = await getProtectedIds(keluarLocal, ['simpanData', 'deleteSurat'], 'id');
    if (Array.isArray(res.pulledMasuk)) {
        await mergePulledRows('suratMasuk', res.pulledMasuk, masukProtected, canReconcile);
    }
    if (Array.isArray(res.pulledKeluar)) {
        await mergePulledRows('suratKeluar', res.pulledKeluar, keluarProtected, canReconcile);
    }

    const localKodeCustom = await localDB.kodeCustom.toArray();
    const localPegawai = await localDB.pegawai.toArray();
    const localSiswa = await localDB.siswa.toArray();
    const localExternalRows = await localDB.suratEksternal.toArray();
    const localKendaliRows = localDB.kendaliSurat ? await localDB.kendaliSurat.toArray() : [];

    const kodeProtected = await getProtectedIds(localKodeCustom, ['saveKodeCustom', 'deleteKodeCustom']);
    const pegawaiProtected = await getProtectedIds(localPegawai, ['savePegawai', 'deletePegawai']);
    const siswaProtected = await getProtectedIds(localSiswa, ['saveSiswa', 'deleteSiswa']);
    const eksternalProtected = await getProtectedIds(localExternalRows, ['insertSuratEksternal', 'updateStatusEksternal']);
    const kendaliProtected = await getProtectedIds(localKendaliRows, ['saveKendali', 'deleteKendali']);

    const localExternalFiles = new Map(localExternalRows
        .filter(row => row.fileInfoRaw && row.fileInfoRaw.data)
        .map(row => [String(row.id), row.fileInfoRaw]));
    const externalRowsWithLocalFiles = (res.pulledEksternal || []).map(row => ({
        ...row,
        ...(localExternalFiles.has(String(row.id)) ? { fileInfoRaw: localExternalFiles.get(String(row.id)) } : {})
    }));
    if (Array.isArray(res.pulledKodeCustom)) {
        await mergePulledRows('kodeCustom', res.pulledKodeCustom, kodeProtected, canReconcile);
    }
    if (Array.isArray(res.pulledPegawai)) {
        await mergePulledRows('pegawai', res.pulledPegawai, pegawaiProtected, canReconcile);
    }
    if (Array.isArray(res.pulledSiswa)) {
        await mergePulledRows('siswa', res.pulledSiswa, siswaProtected, canReconcile);
    }
    if (Array.isArray(res.pulledEksternal)) {
        await mergePulledRows('suratEksternal', externalRowsWithLocalFiles, eksternalProtected, canReconcile);
    }
    if (Array.isArray(res.pulledKendali) && localDB.kendaliSurat) {
        await mergePulledRows('kendaliSurat', res.pulledKendali, kendaliProtected, canReconcile);
    }

    // Otomatis unduh & simpan lampiran Google Drive untuk Surat Masuk Eksternal agar langsung bisa dibuka saat offline
    if (isElectron && Array.isArray(externalRowsWithLocalFiles) && externalRowsWithLocalFiles.length > 0) {
        for (const row of externalRowsWithLocalFiles) {
            const hasDriveFile = row.fileUrl && row.fileUrl !== '-' && /^https?:/i.test(row.fileUrl);
            const hasLocalFile = row.fileInfoRaw && row.fileInfoRaw.data;
            if (hasDriveFile && !hasLocalFile) {
                try {
                    const fileResp = await apiCall('getSuratEksternalFile', { id: row.id });
                    if (fileResp && fileResp.success === true && fileResp.data) {
                        row.fileInfoRaw = {
                            name: fileResp.name || 'lampiran',
                            mimeType: fileResp.mimeType || 'application/octet-stream',
                            data: fileResp.data
                        };
                        await localDB.suratEksternal.put(row);
                    }
                } catch (errFile) {
                    console.warn(`[Sync] Gagal mengunduh lampiran surat eksternal ${row.id}:`, errFile);
                }
            }
        }
    }

    // Otomatis unduh & simpan salinan fisik file dokumen Surat Masuk & Surat Keluar
    // HANYA untuk Electron Desktop agar seluruh berkas lampiran BISA DIBUKA DI DESKTOP SAAT OFFLINE.
    // Pada versi web online, berkas dibuka langsung dari tautan Google Drive sehingga tidak perlu diunduh masal.
    if (isElectron) {
        // 1. Cek Surat Masuk yang memiliki file Google Drive tapi belum tersimpan lokal di SQLite
        try {
            const allMasuk = await localDB.suratMasuk.toArray();
            for (const row of allMasuk) {
                const hasDriveFile = row.fileUrl && row.fileUrl !== '-' && /^https?:/i.test(row.fileUrl);
                const isLocalData = row.fileUrl && row.fileUrl.startsWith('data:');
                if (hasDriveFile && !isLocalData) {
                    try {
                        const fileResp = await apiCall('getArsipSuratFile', { jenis: 'masuk', id: row.id });
                        if (fileResp && fileResp.success === true && fileResp.data) {
                            const localDataUrl = `data:${fileResp.mimeType || 'application/octet-stream'};base64,${fileResp.data}`;
                            await localDB.suratMasuk.update(row.id, { fileUrl: localDataUrl });
                        }
                    } catch (e) {
                        console.warn(`[Sync] Lewati unduh file surat masuk ${row.id}:`, e);
                    }
                }
            }
        } catch (eMasuk) {
            console.warn('[Sync] Gagal sinkronisasi berkas surat masuk:', eMasuk);
        }

        // 2. Cek Surat Keluar yang memiliki file Google Drive tapi belum tersimpan lokal di SQLite
        try {
            const allKeluar = await localDB.suratKeluar.toArray();
            for (const row of allKeluar) {
                const hasDriveFile = row.fileUrl && row.fileUrl !== '-' && /^https?:/i.test(row.fileUrl);
                const isLocalData = row.fileUrl && row.fileUrl.startsWith('data:');
                if (hasDriveFile && !isLocalData) {
                    try {
                        const fileResp = await apiCall('getArsipSuratFile', { jenis: 'keluar', id: row.id });
                        if (fileResp && fileResp.success === true && fileResp.data) {
                            const localDataUrl = `data:${fileResp.mimeType || 'application/octet-stream'};base64,${fileResp.data}`;
                            await localDB.suratKeluar.update(row.id, { fileUrl: localDataUrl });
                        }
                    } catch (e) {
                        console.warn(`[Sync] Lewati unduh file surat keluar ${row.id}:`, e);
                    }
                }
            }
        } catch (eKeluar) {
            console.warn('[Sync] Gagal sinkronisasi berkas surat keluar:', eKeluar);
        }
        // 3. Cek naskah Kendali Surat yang memiliki file Drive agar tersedia offline di desktop
        if (localDB.kendaliSurat) {
            try {
                const allKendali = await localDB.kendaliSurat.toArray();
                for (const row of allKendali) {
                    const hasDriveFile = row.fileUrl && row.fileUrl !== '-' && /^https?:/i.test(row.fileUrl);
                    const hasLocalFile = (row.fileUrl && row.fileUrl.startsWith('data:')) || (row.fileInfoRaw && row.fileInfoRaw.data);
                    if (hasDriveFile && !hasLocalFile) {
                        try {
                            const fileResp = await apiCall('getKendaliFile', { id: row.id });
                            if (fileResp && fileResp.success === true && fileResp.data) {
                                const mime = fileResp.mimeType || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                                await localDB.kendaliSurat.update(row.id, {
                                    fileUrl: `data:${mime};base64,${fileResp.data}`,
                                    fileInfoRaw: { name: fileResp.name || row.fileName || 'naskah.docx', mimeType: mime, data: fileResp.data }
                                });
                            }
                        } catch (eKendaliFile) {
                            console.warn(`[Sync] Lewati unduh file kendali ${row.id}:`, eKendaliFile);
                        }
                    }
                }
            } catch (eKendali) {
                console.warn('[Sync] Gagal sinkronisasi berkas kendali surat:', eKendali);
            }
        }
    }

    if (typeof refreshInboxBadge === 'function') refreshInboxBadge(externalRowsWithLocalFiles);
    if ($('#page-inbox').is(':visible') && typeof loadInboxTable === 'function') await loadInboxTable();
    if (typeof getKendaliSuratFromStorage === 'function') {
        try { await getKendaliSuratFromStorage(); } catch (_) { }
    }
    if (typeof updateKendaliBadge === 'function') updateKendaliBadge();
    if ($('#page-kendali').is(':visible') && typeof loadKendaliSuratTable === 'function') {
        try { await loadKendaliSuratTable(); } catch (_) { }
    }

    if (res.pulledSettings) {
        if (typeof renderAppAttributes === 'function') {
            renderAppAttributes(res.pulledSettings);
        } else {
            localStorage.setItem('sidimas_settings', JSON.stringify(res.pulledSettings));
            await localDB.appSettings.put({ id: 'config', data: res.pulledSettings });
        }

        // Jika ada informasi berkas SOP pada pengaturan cloud, sinkronkan ke cache lokal SOP
        if (res.pulledSettings.sop_pdf_url || res.pulledSettings.sop_pdf_file_id) {
            let sUrl = res.pulledSettings.sop_pdf_preview_url || res.pulledSettings.sop_pdf_url || '';
            if (sUrl.includes('drive.google.com/file/d/')) {
                const m = sUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
                if (m && m[1]) sUrl = `https://drive.google.com/file/d/${m[1]}/preview`;
            }
            if (sUrl) localStorage.setItem('sidimas_sop_pdf_url', sUrl);

            let sMeta = null;
            if (res.pulledSettings.sop_pdf_meta) {
                try { sMeta = JSON.parse(res.pulledSettings.sop_pdf_meta); } catch (_) { }
            }
            if (!sMeta) {
                sMeta = {
                    name: res.pulledSettings.sop_pdf_name || res.pulledSettings.sop_pdf_filename || 'SOP_Persuratan_Resmi.pdf',
                    sizeText: res.pulledSettings.sop_pdf_size || 'PDF',
                    updatedAt: res.pulledSettings.sop_pdf_updated || 'Tersimpan di Cloud',
                    origin: 'cloud_drive',
                    fileId: res.pulledSettings.sop_pdf_file_id,
                    url: sUrl
                };
            }
            localStorage.setItem('sidimas_sop_pdf_meta', JSON.stringify(sMeta));
            if (typeof updateSopTabUI === 'function') updateSopTabUI();
        }
    }

    return {
        pendingQueue: pendingQueue.length - pendingQueue.filter(item => {
            const result = queueResultById.get(String(item.id));
            return result && result.success === true;
        }).length,
        pendingMasuk: pendingMasuk.filter(item => !(masukResults.get(String(item.id)) || {}).success).length,
        pendingKeluar: pendingKeluar.filter(item => !(keluarResults.get(String(item.id)) || {}).success).length,
        pendingKendali: pendingKendali.filter(item => !(kendaliResults.get(String(item.id)) || {}).success).length
    };
}

function openSyncModal() {
    let savedUrl;
    if (typeof isElectron !== 'undefined' && isElectron) {
        savedUrl = typeof getFallbackGasUrl === 'function' ? getFallbackGasUrl() : API_URL;
    } else {
        savedUrl = localStorage.getItem('sidimas_api_url') || (typeof API_URL !== 'undefined' ? API_URL : "") || "";
    }
    if (!savedUrl || savedUrl.trim() === "") {
        try {
            const s = JSON.parse(localStorage.getItem('sidimas_settings') || "{}");
            if (s.link_exec) savedUrl = s.link_exec;
        } catch (e) { }
    }
    const isDeprecatedUrl = (typeof isLegacyEndpointUrl === 'function')
        ? isLegacyEndpointUrl(savedUrl)
        : (savedUrl && savedUrl.includes('AKfycbx-QE31idTvmhqH9FkDY2eqqA1Mpkwpo2nsAdS5yvTrmuXjmrNhTwz9Rc6v0eeFxkA'));
    if (!savedUrl || savedUrl.trim() === "" || isDeprecatedUrl) {
        savedUrl = (typeof getFallbackGasUrl === 'function') ? getFallbackGasUrl() : "https://script.google.com/macros/s/AKfycbwJpjZ_xRTynOB2ykdsqX2iIPI-hrmlU9t0uXSCzp6FmkYuhKd1uq-fuR7PhAVaiVSh/exec";
    }
    $('#syncLinkExec').val(savedUrl);
    new bootstrap.Modal('#modalSync').show();
}

function processSyncModal() {
    const url = $('#syncLinkExec').val().trim();
    if (!url) {
        Swal.fire('Info', 'Harap isi Link Web App URL (GAS) terlebih dahulu.', 'info');
        return;
    }

    localStorage.setItem('sidimas_api_url', url);
    if (typeof isElectron !== 'undefined' && isElectron) {
        localStorage.setItem('sidimas_api_url_custom', url);
    }
    API_URL = url;

    const modal = bootstrap.Modal.getInstance('#modalSync');
    if (modal) modal.hide();

    syncToCloud();
}

async function verifyBatchAfterLostResponse(payload, originalError) {
    const verification = await apiCall('verifySyncBatch', {
        masuk: (payload.suratMasuk || []).map(record => record.id),
        keluar: (payload.suratKeluar || []).map(record => record.id),
        kendali: (payload.kendaliSurat || []).map(record => record.id)
    });
    if (!verification || verification.success !== true) {
        throw new Error(`${originalError || 'Balasan sinkronisasi tidak diterima.'}; verifikasi server gagal: ${verification && (verification.message || verification.error) || 'respons tidak valid'}`);
    }
    return {
        success: true,
        masukResults: verification.masukResults || [],
        keluarResults: verification.keluarResults || [],
        kendaliResults: verification.kendaliResults || [],
        queueResults: [],
        pulledMasuk: [],
        pulledKeluar: [],
        pulledSettings: null,
        pulledKodeCustom: [],
        pulledPegawai: [],
        pulledSiswa: [],
        pulledEksternal: [],
        pulledKendali: [],
        verifiedAfterLostResponse: true
    };
}

async function syncToCloud() {
    const btn = $('#btnSyncMain');
    const originalHTML = btn.html();
    btn.html('<span class="spinner-border spinner-border-sm me-2"></span> Menyinkronkan...').prop('disabled', true);
    
    let syncProgress = 0;
    Swal.fire({ 
        title: 'Sinkronisasi Cloud', 
        html: `Sedang menghubungi server...<br>
               <div class="progress mt-3" style="height: 20px;">
                   <div id="syncProgressBar" class="progress-bar progress-bar-striped progress-bar-animated bg-primary" role="progressbar" style="width: 0%;" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100">0%</div>
               </div>`, 
        allowOutsideClick: false, 
        showConfirmButton: false 
    });

    const progressInterval = setInterval(() => {
        if (syncProgress < 90) {
            syncProgress += Math.floor(Math.random() * 10) + 2;
            if (syncProgress > 90) syncProgress = 90;
            const pb = document.getElementById('syncProgressBar');
            if(pb) {
                pb.style.width = syncProgress + '%';
                pb.innerText = syncProgress + '%';
                pb.setAttribute('aria-valuenow', syncProgress);
            }
        }
    }, 600);

    try {
        const payload = await collectPendingSyncData();
        const pendingMasuk = payload.suratMasuk;
        const pendingKeluar = payload.suratKeluar;
        const pendingKendali = payload.kendaliSurat;
        const hapusAntrian = payload.deleteQueue;

        const submittedCount = pendingMasuk.length + pendingKeluar.length + pendingKendali.length + hapusAntrian.length;

        let res;
        let responseError = '';
        try {
            res = await apiCall('syncBatch', payload);
            if (res && (res.error || res.success !== true)) {
                responseError = res.message || res.error || 'Server tidak memberikan konfirmasi sinkronisasi.';
            }
        } catch (error) {
            responseError = error.message || String(error);
        }
        if (responseError) {
            console.warn('[SiDiMAS Sync] Memeriksa ID surat setelah balasan gagal:', responseError);
            res = await verifyBatchAfterLostResponse(payload, responseError);
        }
        clearInterval(progressInterval);
        
        if (res && res.success === true) {
            const outcome = await applySyncResponse(res, pendingMasuk, pendingKeluar, hapusAntrian, pendingKendali);
            const pb = document.getElementById('syncProgressBar');
            if(pb) {
                pb.style.width = '100%';
                pb.innerText = '100%';
                pb.setAttribute('aria-valuenow', 100);
            }
            
            if (typeof loadKodeCustomTable === 'function') loadKodeCustomTable();
            if (typeof loadPegawai === 'function') loadPegawai();
            if (typeof loadSiswa === 'function') loadSiswa();
            // Sinkronisasi dokumen SOP dua arah (Google Drive induk <-> database SQLite laptop)
            let sopSyncWarning = '';
            if (typeof syncSopTwoWay === 'function') {
                try {
                    const sopResult = await syncSopTwoWay();
                    if (sopResult?.success === false) sopSyncWarning = sopResult.message || 'File SOP belum berhasil diunduh.';
                } catch (sopError) {
                    sopSyncWarning = sopError.message || String(sopError);
                }
            }

            const pendingCount = outcome.pendingQueue + outcome.pendingMasuk + outcome.pendingKeluar + (outcome.pendingKendali || 0);
            const sentMasuk = pendingMasuk.length;
            const sentKeluar = pendingKeluar.length;
            const sentKendali = pendingKendali.length;
            const sentQueue = hapusAntrian.length;
            const sentSummary = `Surat masuk: ${sentMasuk - outcome.pendingMasuk}/${sentMasuk} berhasil<br>Surat keluar: ${sentKeluar - outcome.pendingKeluar}/${sentKeluar} berhasil<br>Kendali surat: ${sentKendali - (outcome.pendingKendali || 0)}/${sentKendali} berhasil<br>Aksi antrean: ${sentQueue - outcome.pendingQueue}/${sentQueue} berhasil`;
            
            const pulledMasukCount = Array.isArray(res.pulledMasuk) ? res.pulledMasuk.length : 0;
            const pulledKeluarCount = Array.isArray(res.pulledKeluar) ? res.pulledKeluar.length : 0;
            const pulledKendaliCount = Array.isArray(res.pulledKendali) ? res.pulledKendali.length : 0;
            const pulledSummary = `Surat Masuk: ${pulledMasukCount} data, Surat Keluar: ${pulledKeluarCount} data, Kendali Surat: ${pulledKendaliCount} data`;

            if (sopSyncWarning) {
                Swal.fire('Data Tersinkron, SOP Belum Terunduh', `${sentSummary}<br><br><b>Dokumen SOP:</b> ${sopSyncWarning}`, 'warning');
            } else if (res.pullWarning) {
                Swal.fire('Data Terkirim, Refresh Tertunda', `${sentSummary}<br><br>Data terbaru belum seluruhnya dimuat: ${res.pullWarning}`, 'warning');
            } else if (pendingCount) {
                Swal.fire('Sinkronisasi Sebagian', `${sentSummary}<br><br>${pendingCount} item belum terkonfirmasi dan tetap pending di perangkat.`, 'warning');
            } else {
                const title = res.verifiedAfterLostResponse ? 'Berhasil Diverifikasi' : 'Sinkronisasi Sukses';
                const detailMsg = submittedCount > 0 
                    ? `${sentSummary}<br><br><b>Data Online Terunduh:</b><br>${pulledSummary}<br><br>${res.verifiedAfterLostResponse ? 'Surat yang sudah tercatat di Spreadsheet berhasil diverifikasi.' : 'Data lokal dan Spreadsheet telah disinkronkan dua arah.'}`
                    : `<b>Data Online Terunduh:</b><br>${pulledSummary}<br><br>Data terbaru dari Spreadsheet berhasil disinkronkan ke lokal.`;
                Swal.fire(title, detailMsg, 'success');
            }
            refreshAllTables();
            if ($('#page-agenda').is(':visible')) {
                if (typeof refreshTable === 'function') {
                    const isKeluarActive = $('#keluar-tab').hasClass('active') || $('#tab-keluar').hasClass('show active');
                    refreshTable(isKeluarActive ? 'keluar' : 'masuk');
                }
            }
        } else {
            Swal.fire('Gagal Sinkronisasi', res && (res.message || res.error) || 'Server tidak mengonfirmasi sinkronisasi.', 'error');
        }
    } catch (err) {
        clearInterval(progressInterval);
        console.error('[SiDiMAS Sync Error]', err);
        if (!API_URL) {
            Swal.fire('Info', 'Harap isi Link Web App URL (GAS) terlebih dahulu.', 'info');
        } else {
            Swal.fire('Balasan Sinkronisasi Gagal', `<b>Pesan Error:</b><br><code style="font-size:11px;word-break:break-all">${err.message || err}</code><br><br>Periksa koneksi dan URL GAS. Jika koneksi putus setelah server menerima data, sebagian perubahan mungkin sudah masuk ke Spreadsheet; data lokal tetap pending dan aman untuk dicoba sinkron kembali.`, 'error');
        }
    } finally {
        clearInterval(progressInterval);
        btn.html(originalHTML).prop('disabled', false);
    }
}

let silentSyncPromise = null;

async function silentSync() {
    const cloudAvailable = !isElectron && typeof isAppOnline === 'function' && isAppOnline();
    if (!cloudAvailable) return null;
    if (silentSyncPromise) return silentSyncPromise;

    silentSyncPromise = (async () => {
        try {
            const pending = await collectPendingSyncData();
            const hasPending = pending.suratMasuk.length || pending.suratKeluar.length || (pending.kendaliSurat && pending.kendaliSurat.length) || pending.deleteQueue.length;
            if (!hasPending) return null;

            const res = await apiCall('syncBatch', pending);
            if (res && res.success === true) {
                const outcome = await applySyncResponse(res, pending.suratMasuk, pending.suratKeluar, pending.deleteQueue, pending.kendaliSurat);
                if (typeof refreshAllTables === 'function') refreshAllTables();
                if ($('#page-agenda').is(':visible') && typeof refreshTable === 'function') {
                    const isKeluarActive = $('#keluar-tab').hasClass('active') || $('#tab-keluar').hasClass('show active');
                    refreshTable(isKeluarActive ? 'keluar' : 'masuk');
                }
                if (typeof syncSopTwoWay === 'function') {
                    try { await syncSopTwoWay(); } catch (_) { }
                }
                return outcome;
            }
            console.warn('[SiDiMAS Silent Sync] Server tidak mengonfirmasi sinkronisasi:', res && res.message);
        } catch (err) {
            console.error('[SiDiMAS Silent Sync Error]', err);
        }
        return null;
    })();

    try {
        return await silentSyncPromise;
    } finally {
        silentSyncPromise = null;
    }
}

function updateConnectionBadge() {
    const badge = $('#badgeKoneksi');
    if (!badge.length) return;
    if (navigator.onLine) {
        badge.removeClass('bg-secondary bg-danger').addClass('bg-success').text('Online');
    } else {
        badge.removeClass('bg-success bg-danger').addClass('bg-secondary').text('Offline');
    }
}

window.addEventListener('online', () => {
    updateConnectionBadge();
    silentSync();
});

window.addEventListener('offline', () => {
    updateConnectionBadge();
});

$(document).ready(function () {
    updateConnectionBadge();
});

async function collectPendingSyncData() {
    let kendaliPending = [];
    if (localDB.kendaliSurat) {
        try {
            kendaliPending = (await localDB.kendaliSurat.toArray()).filter(r => r && r.sync_status === 'pending');
        } catch (_) {
            kendaliPending = [];
        }
    }
    return {
        suratMasuk: await localDB.suratMasuk.where('sync_status').equals('pending').toArray(),
        suratKeluar: await localDB.suratKeluar.where('sync_status').equals('pending').toArray(),
        kendaliSurat: kendaliPending,
        deleteQueue: await localDB.antrianSync.where('status').equals('pending').toArray()
    };
}

/* =============================================================
   SISTEM CACHE 6 JAM — DATA SELALU FRESH DI SEMUA BROWSER
   =============================================================
   Setiap browser (HP / Laptop) menyimpan timestamp pull terakhir.
   Jika sudah > 6 jam, data otomatis ditarik ulang dari Spreadsheet.
   invalidateCache() dipanggil setelah data berubah agar browser
   lain dapat data terbaru di sesi berikutnya.
   ============================================================= */

const CACHE_DURATION_MS = 6 * 60 * 60 * 1000; // 6 jam dalam milidetik

function invalidateCache() {
    localStorage.removeItem('sidimas_cache_ts');
}

function isCacheExpired() {
    const ts = localStorage.getItem('sidimas_cache_ts');
    if (!ts) return true; // belum pernah pull = selalu expired
    return (Date.now() - parseInt(ts, 10)) > CACHE_DURATION_MS;
}

function setCacheFresh() {
    localStorage.setItem('sidimas_cache_ts', String(Date.now()));
}

let isAutoRefreshing = false;

/**
 * Dipanggil otomatis setelah login dan saat halaman dibuka (online mode).
 * Menarik SEMUA data terbaru dari Spreadsheet jika cache expired / baru login.
 * @param {boolean} force - Paksa refresh meskipun cache masih fresh
 */
async function autoRefreshOnlineCache(force = false) {
    if (!isAppOnline() || isAutoRefreshing) return;

    const pending = await collectPendingSyncData();
    const hasPending = pending.suratMasuk.length || pending.suratKeluar.length || (pending.kendaliSurat && pending.kendaliSurat.length) || pending.deleteQueue.length;
    if (!force && !hasPending && !isCacheExpired()) {
        console.log('[SiDiMAS] Cache masih fresh (< 6 jam), skip pull.');
        return;
    }

    isAutoRefreshing = true;
    console.log('[SiDiMAS] Cache expired / login baru. Menarik semua data dari Spreadsheet...');
    try {
        const res = await apiCall('syncBatch', pending);

        if (res && res.success === true) {
            const outcome = await applySyncResponse(res, pending.suratMasuk, pending.suratKeluar, pending.deleteQueue, pending.kendaliSurat);

            if (outcome.pendingQueue + outcome.pendingMasuk + outcome.pendingKeluar + (outcome.pendingKendali || 0) === 0) setCacheFresh();

            // Refresh semua tampilan yang sedang aktif tanpa memicu apiCall baru
            if (typeof refreshAllTables === 'function') refreshAllTables();
            if ($('#page-agenda').is(':visible') && typeof refreshTable === 'function') {
                const isKeluarActive = $('#keluar-tab').hasClass('active') || $('#tab-keluar').hasClass('show active');
                refreshTable(isKeluarActive ? 'keluar' : 'masuk');
            }
            if ($('#page-referensi').is(':visible') && typeof loadDataReferensi === 'function') loadDataReferensi();

            console.log('[SiDiMAS] Refresh selesai; antrean tertunda:', outcome.pendingQueue + outcome.pendingMasuk + outcome.pendingKeluar + (outcome.pendingKendali || 0));
        }
    } catch (err) {
        console.warn('[SiDiMAS] Gagal refresh cache dari server:', err.message);
    } finally {
        isAutoRefreshing = false;
    }
}

/* --- FUNGSI ANIMASI KOTAK LOGIN DI HP --- */
function toggleMobileLogin(action) {
    if (action === 'show') {
        $('#boxLeft').hide();
        $('#boxRight').fadeIn(300);
    } else {
        $('#boxRight').hide();
        $('#boxLeft').fadeIn(300);
    }
}

/* --- MANAJEMEN USER (Online/Offline aware) --- */

/**
 * Buka modal tambah/edit user.
 * Mode online: username readonly (tidak boleh ubah), password bisa edit.
 * Mode offline/desktop: tidak bisa akses (tombol tidak ditampilkan).
 */
function modalUser(m, u, p, r, n) {
    const online = isAppOnline();
    $('#uMode').val(m);

    if (m === 'add') {
        $('#uName').val('').prop('readonly', false);
        $('#uPass').val('');
        $('#uFull').val('');
        $('#uRole').val('User');
        $('#uPass').prop('required', true);
    } else {
        // Edit: username selalu readonly
        $('#uOld').val(u);
        $('#uName').val(u).prop('readonly', true);
        $('#uPass').val(''); // kosongkan — isi baru jika ingin ganti password

        let normalizedRole = 'User';
        if (/kepsek|kepala/i.test(r)) {
            normalizedRole = 'Kepsek';
        } else if (/admin/i.test(r)) {
            normalizedRole = 'Admin';
        } else {
            normalizedRole = 'User';
        }
        $('#uRole').val(normalizedRole);
        $('#uFull').val(n);

        if (online) {
            // Mode Online: password bisa diedit (biarkan kosong = tidak ganti)
            $('#uPass').prop('required', false);
            $('#uPass').attr('placeholder', 'Kosongkan jika tidak ingin ganti password');
        } else {
            // Mode Offline: password tidak bisa diedit
            $('#uPass').val('******').prop('readonly', true);
        }
    }

    new bootstrap.Modal('#modalUser').show();
}

function submitUser(e) {
    e.preventDefault();
    showLoadingTimer('Menyimpan User...');
    apiCall('saveUser', Object.fromEntries(new FormData(e.target))).then(r => {
        if (r.success) {
            Swal.fire('Berhasil', 'Data pengguna berhasil disimpan.', 'success');
            bootstrap.Modal.getInstance('#modalUser').hide();
            loadUsers();
        } else {
            Swal.fire('Gagal', r.message, 'error');
        }
    });
}

/**
 * Tampilkan daftar user.
 * Online: tarik dari Spreadsheet (real-time), tampilkan tombol Edit/Hapus.
 * Offline/Desktop: tampilkan pesan bahwa manajemen user hanya tersedia online.
 */
function loadUsers() {
    const online = isAppOnline();
    const $tbody = $('#tbody-users');

    if (!online) {
        if (typeof loadUserInfoPage === 'function') loadUserInfoPage();
        return;
    }

    $tbody.html('<tr><td colspan="6" class="text-center"><span class="spinner-border spinner-border-sm"></span> Memuat...</td></tr>');

    apiCall('getUsersList')
        .then(r => {
            if (!r || r.length === 0) {
                $tbody.html('<tr><td colspan="6" class="text-center text-muted">Belum ada data pengguna.</td></tr>');
                return;
            }
            const escU = (v) => String(v === undefined || v === null ? '' : v)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
            let h = '';
            r.forEach((u, idx) => {
                const rawRole = String(u[2] || '').trim();
                let roleBadge = '<span class="badge bg-secondary">User</span>';
                if (/admin/i.test(rawRole)) {
                    roleBadge = '<span class="badge bg-primary">Admin</span>';
                } else if (/kepsek|kepala/i.test(rawRole)) {
                    roleBadge = '<span class="badge bg-warning text-dark">Kepsek</span>';
                }
                h += `<tr>
                    <td>${idx + 1}</td>
                    <td><strong>${escU(u[0])}</strong></td>
                    <td><span class="badge bg-secondary">••••••</span></td>
                    <td>${roleBadge}</td>
                    <td>${escU(u[3] || '-')}</td>
                    <td>
                        <button class="btn btn-sm btn-warning me-1 btn-user-edit" data-u="${escU(u[0])}" data-role="${escU(u[2])}" data-nama="${escU(u[3] || '')}" title="Edit User & Password">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-sm btn-danger btn-user-del" data-u="${escU(u[0])}" title="Hapus">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>`;
            });
            $tbody.html(h);
            $tbody.off('click', '.btn-user-edit').on('click', '.btn-user-edit', function () {
                const btn = $(this);
                modalUser('edit', btn.attr('data-u') || '', '', btn.attr('data-role') || '', btn.attr('data-nama') || '');
            });
            $tbody.off('click', '.btn-user-del').on('click', '.btn-user-del', function () {
                delUser($(this).attr('data-u') || '');
            });
        })
        .catch(err => {
            $tbody.html('<tr><td colspan="6" class="text-center text-danger">Gagal memuat data pengguna dari server.</td></tr>');
            console.error('[SiDiMAS] loadUsers error:', err);
        });
}


function delUser(u) { if (confirm('Hapus User ini?')) apiCall('deleteUser', { u: u }).then(loadUsers); }
function modalPrivasi() { new bootstrap.Modal(document.getElementById('modalPrivasi')).show(); }

function modalHelpdesk() {
    let email = $('#txtEmail').text() || "info@sekolah.sch.id";
    let web = $('#txtWeb').text() || "www.sekolah.sch.id";
    let telp = $('#inTelp').val() || "-";
    let wa = $('#inWaAdmin').val() || "";

    let waText = wa ? `<a href="https://wa.me/${wa.replace(/[^0-9]/g, '')}" target="_blank">${wa}</a>` : "Silakan hubungi Admin Sekolah";

    Swal.fire({
        title: 'Helpdesk Sekolah',
        html: `
            <div class="text-start mt-3" style="font-size: 0.95rem;">
                <p><i class="fas fa-phone-alt text-secondary me-2"></i> <strong>No Telp:</strong><br> <a href="tel:${telp}">${telp}</a></p>
                <p><i class="fab fa-whatsapp text-success me-2"></i> <strong>WhatsApp Admin:</strong><br> ${waText}</p>
                <p><i class="fas fa-envelope text-primary me-2"></i> <strong>Email:</strong><br> <a href="mailto:${email}">${email}</a></p>
                <p><i class="fas fa-globe text-info me-2"></i> <strong>Website:</strong><br> <a href="http://${web}" target="_blank">${web}</a></p>
            </div>
        `,
        icon: 'info',
        confirmButtonText: 'Tutup',
        confirmButtonColor: 'var(--main-color)'
    });
}

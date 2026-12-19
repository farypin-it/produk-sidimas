/* --- KODE KLASIFIKASI CUSTOM --- */
async function loadKodeKlasifikasi() {
    const sumber = $('input[name="sumberKode"]:checked').val() || 'permendagri';
    let o = '<option value="">-- Pilih Kode (Ketik untuk mencari...) --</option>';

    if (sumber === 'permendagri') {
        const list = (typeof KODE_KLASIFIKASI_LOKAL !== 'undefined' ? KODE_KLASIFIKASI_LOKAL : (typeof window !== 'undefined' ? window.KODE_KLASIFIKASI_LOKAL : null)) || [];
        if (list && list.length > 0) {
            list.forEach(k => o += `<option value="${k.c}">${k.l}</option>`);
        } else {
            o = '<option value="">-- Gagal Memuat Kode Permendagri --</option>';
        }
    } else {
        try {
            const customCodes = (typeof localDB !== 'undefined' && localDB.kodeCustom) ? await localDB.kodeCustom.toArray() : [];
            if (customCodes && customCodes.length > 0) {
                customCodes.forEach(k => o += `<option value="${k.kode}">${k.kode} - ${k.uraian}</option>`);
            } else {
                o = '<option value="">-- Belum Ada Kode Klasifikasi Daerah --</option>';
            }
        } catch (e) {
            console.error('Gagal meload kode custom:', e);
            o = '<option value="">-- Gagal Memuat Kode Daerah --</option>';
        }
    }

    const $sel = $('#selKodeArsip');
    const valLama = $sel.val();

    // Hancurkan instance Select2 lama jika sudah ada agar data adapter baru ter-generate dengan benar
    if ($sel.data('select2') || $sel.hasClass('select2-hidden-accessible')) {
        try {
            $sel.select2('destroy');
        } catch (e) {
            console.warn('Select2 destroy error:', e);
        }
    }
    
    // Perbarui isi select
    $sel.empty().append(o);

    // Inisialisasi ulang Select2 dengan opsi terbaru
    try {
        $sel.select2({
            theme: 'bootstrap-5',
            width: 'resolve',
            placeholder: '-- Pilih Kode (Ketik untuk mencari...) --',
            allowClear: true
        });

        // Pastikan perubahan nilai langsung memperbarui nomor surat
        $sel.off('select2:select.update change.update').on('select2:select.update change.update', function () {
            if (typeof updatePreview === 'function') updatePreview();
            if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
        });

        if (valLama && $sel.find(`option[value="${valLama}"]`).length > 0) {
            $sel.val(valLama).trigger('change');
        } else {
            $sel.trigger('change');
        }
    } catch (e) {
        console.warn('Select2 init error:', e);
    }
}



function escapeKcHtml(v) {
    return String(v === undefined || v === null ? '' : v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function loadKodeCustomTable() {
    let tbody = '';
    try {
        const customCodes = await localDB.kodeCustom.toArray();
        if (customCodes && customCodes.length > 0) {
            customCodes.forEach((k, index) => {
                tbody += `<tr>
                    <td class="text-center">${index + 1}</td>
                    <td class="fw-bold">${escapeKcHtml(k.kode)}</td>
                    <td>${escapeKcHtml(k.uraian)}</td>
                    <td class="text-center">
                        <button class="btn btn-sm btn-outline-primary me-1 btn-kc-edit" data-id="${escapeKcHtml(k.id)}" data-kode="${escapeKcHtml(k.kode)}" data-uraian="${escapeKcHtml(k.uraian)}"><i class="fas fa-edit"></i></button>
                        <button class="btn btn-sm btn-outline-danger btn-kc-del" data-id="${escapeKcHtml(k.id)}"><i class="fas fa-trash"></i></button>
                    </td>
                </tr>`;
            });
        } else {
            tbody = '<tr><td colspan="4" class="text-center text-muted">Belum ada data kode klasifikasi daerah.</td></tr>';
        }
    } catch (e) {
        tbody = '<tr><td colspan="4" class="text-center text-danger">Gagal memuat data kode klasifikasi daerah.</td></tr>';
    }
    const $tbody = $('#tbody-kodecustom');
    $tbody.html(tbody);
    $tbody.off('click', '.btn-kc-edit').on('click', '.btn-kc-edit', function () {
        const btn = $(this);
        editKodeCustom(btn.attr('data-id') || '', btn.attr('data-kode') || '', btn.attr('data-uraian') || '');
    });
    $tbody.off('click', '.btn-kc-del').on('click', '.btn-kc-del', function () {
        hapusKodeCustom($(this).attr('data-id') || '');
    });
    if ($('#cariKodeCustom').val()) filterKodeCustom();
}

function filterKodeCustom() {
    const q = ($('#cariKodeCustom').val() || '').trim().toLowerCase();
    $('#tbody-kodecustom tr').each(function () {
        const $tr = $(this);
        if ($tr.find('td').length < 3) return;
        const text = ($tr.text() || '').toLowerCase();
        $tr.toggle(!q || text.includes(q));
    });
}

function modalImportExcel() {
    const form = document.getElementById('fImportExcel');
    if (form) form.reset();
    const el = document.getElementById('modalImportExcel');
    if (el) bootstrap.Modal.getOrCreateInstance(el).show();
}

function downloadTemplateExcel() {
    if (typeof XLSX === 'undefined') {
        return Swal.fire('Library Tidak Tersedia', 'Library XLSX belum dimuat.', 'error');
    }
    const ws = XLSX.utils.aoa_to_sheet([
        ['Kode', 'Uraian'],
        ['400.3.8.1', 'Surat Keterangan Siswa (Contoh)'],
        ['800.1.11.1', 'Surat Tugas Dinas (Contoh)']
    ]);
    ws['!cols'] = [{ wch: 18 }, { wch: 45 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'KodeKlasifikasi');
    XLSX.writeFile(wb, 'Template_Kode_Klasifikasi_SiDiMAS.xlsx');
}

async function prosesImportExcel() {
    const fileInput = document.getElementById('fileExcelImport');
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (!file) {
        return Swal.fire('Pilih File', 'Pilih file Excel (.xlsx / .xls) terlebih dahulu.', 'warning');
    }
    if (typeof XLSX === 'undefined') {
        return Swal.fire('Library Tidak Tersedia', 'Library XLSX tidak tersedia.', 'error');
    }

    Swal.fire({ title: 'Mengimpor Kode Klasifikasi...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

        const items = [];
        rows.forEach((r, idx) => {
            if (!Array.isArray(r) || r.length < 2) return;
            const c0 = String(r[0] || '').trim();
            const c1 = String(r[1] || '').trim();
            if (!c0 || !c1) return;
            if (idx === 0 && /^kode/i.test(c0) && /uraian|nama|ket/i.test(c1)) return;
            items.push({
                id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `kc_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                kode: c0,
                uraian: c1
            });
        });

        if (items.length === 0) {
            return Swal.fire('Data Kosong', 'Tidak ada baris Kode & Uraian valid yang ditemukan pada sheet pertama Excel.', 'warning');
        }

        const isOnline = typeof isAppOnline === 'function' && isAppOnline();
        let okCount = 0;
        for (const payload of items) {
            await localDB.kodeCustom.put(payload);
            const qId = await localDB.antrianSync.put({ action: 'saveKodeCustom', payload, status: 'pending' });
            if (isOnline) {
                try {
                    const res = await apiCall('saveKodeCustom', payload);
                    if (res && res.success && qId !== undefined) await localDB.antrianSync.delete(qId);
                } catch (_) { }
            }
            okCount++;
        }

        bootstrap.Modal.getInstance(document.getElementById('modalImportExcel'))?.hide();
        await loadKodeCustomTable();
        if (!$('#page-buat').hasClass('hide')) loadKodeKlasifikasi();
        Swal.fire('Import Selesai', `${okCount} kode klasifikasi berhasil diimpor.`, 'success');
    } catch (err) {
        Swal.fire('Gagal Import', err.message || String(err), 'error');
    }
}

function editKodeCustom(id, kode, uraian) {
    $('#kc_id').val(id);
    $('#kc_kode').val(kode);
    $('#kc_uraian').val(uraian);
    $('#kc_kode').focus();
}

async function readLocalSettings() {
    let dbData = {};
    let lsData = {};
    try {
        const rows = await localDB.appSettings.toArray();
        const found = rows.find(row => row.id === 'config');
        if (found && found.data) {
            dbData = (typeof found.data === 'string' ? JSON.parse(found.data) : found.data) || {};
        }
    } catch (e) { }
    try {
        lsData = JSON.parse(localStorage.getItem('sidimas_settings') || '{}') || {};
    } catch (e) { }
    return { ...dbData, ...lsData };
}

async function saveSettingPatchLocally(settings, payload) {
    if (isAppOnline()) {
        const response = await apiCall('saveSettings', payload);
        if (!response || response.success !== true) {
            throw new Error(response && response.message || 'Spreadsheet tidak mengonfirmasi penyimpanan pengaturan.');
        }

        let settingsToCache = settings;
        try {
            const serverSettings = await apiCall('getSettings');
            const serverData = (serverSettings && serverSettings.success === true && serverSettings.data)
                ? serverSettings.data
                : ((serverSettings && serverSettings.success === undefined && typeof serverSettings === 'object' && serverSettings.nama_sekolah !== undefined) ? serverSettings : null);
            if (serverData && typeof serverData === 'object') {
                settingsToCache = { ...settings, ...serverData };
                Object.assign(settings, settingsToCache);
            }
        } catch (error) {
            console.warn('[SiDiMAS] Pengaturan tersimpan di Spreadsheet, tetapi cache lengkap gagal dimuat:', error);
        }
        if (typeof safePersistSettingsCache === 'function') {
            safePersistSettingsCache(settingsToCache, typeof API_URL !== 'undefined' ? API_URL : '');
        } else {
            try {
                localStorage.setItem('sidimas_settings', JSON.stringify(settingsToCache));
            } catch (error) {
                console.warn('[SiDiMAS] Pengaturan tersimpan di Spreadsheet, tetapi cache browser gagal diperbarui:', error);
            }
            if (typeof localDB !== 'undefined' && localDB && localDB.appSettings) {
                try { await localDB.appSettings.put({ id: 'config', data: settingsToCache }); } catch (_) { }
            }
        }
        if (typeof invalidateCache === 'function') invalidateCache();
        return true;
    }

    if (!isElectron) {
        throw new Error('Koneksi ke Spreadsheet diperlukan untuk menyimpan pengaturan versi web.');
    }

    await localDB.appSettings.put({ id: 'config', data: JSON.stringify(settings) });
    localStorage.setItem('sidimas_settings', JSON.stringify(settings));
    await localDB.antrianSync.put({ action: 'saveSettings', payload, status: 'pending' });
    return false;
}

async function simpanKodeLembaga() {
    const kode = ($('#inKodeLembaga').val() || '').trim();
    if (!kode) return Swal.fire('Perhatian', 'Ketik Kode Lembaga terlebih dahulu.', 'warning');
    Swal.fire({ title: 'Menyimpan...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const settings = await readLocalSettings();
        settings.kode_lembaga = kode;
        const savedOnline = await saveSettingPatchLocally(settings, { kodeLembaga: kode });
        renderAppAttributes(settings);
        Swal.close();
        Swal.fire({
            icon: savedOnline ? 'success' : 'warning',
            title: savedOnline ? 'Kode Lembaga Disimpan' : 'Tersimpan Lokal',
            text: savedOnline ? 'Kode berhasil disimpan ke Spreadsheet dan diperbarui di perangkat ini.' : `Kode "${kode}" aman di lokal dan akan dicoba sync otomatis.`,
            timer: 1800,
            showConfirmButton: false
        });
    } catch (error) {
        Swal.fire('Gagal Menyimpan Pengaturan', error.message || String(error), 'error');
    }
}

async function simpanPimpinan() {
    const nama = ($('#inKepsekNama').val() || '').trim();
    const nip = ($('#inKepsekNip').val() || '').trim();
    const pangkat = ($('#inKepsekPangkat').val() || '').trim();
    if (!nama) return Swal.fire('Perhatian', 'Nama Kepala Sekolah wajib diisi.', 'warning');

    Swal.fire({ title: 'Menyimpan...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const settings = await readLocalSettings();
        settings.kepsek_nama = nama;
        settings.kepsek_nip = nip;
        settings.kepsek_pangkat = pangkat;
        const payload = { kepsekNama: nama, kepsekNip: nip, kepsekPangkat: pangkat };
        const savedOnline = await saveSettingPatchLocally(settings, payload);
        renderAppAttributes(settings);
        Swal.close();
        Swal.fire({
            icon: savedOnline ? 'success' : 'warning',
            title: savedOnline ? 'Disimpan' : 'Tersimpan Lokal',
            text: savedOnline ? 'Data pimpinan berhasil disimpan ke Spreadsheet dan diperbarui di perangkat ini.' : 'Data pimpinan aman di lokal dan akan dicoba sync otomatis.',
            timer: 1800,
            showConfirmButton: false
        });
    } catch (error) {
        Swal.fire('Gagal Menyimpan Pengaturan', error.message || String(error), 'error');
    }
}

async function simpanKodeCustom(e) {
    e.preventDefault();
    let id = $('#kc_id').val();
    if (!id) id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'kc_' + Date.now() + Math.random().toString(36).substring(2);
    const payload = { id, kode: ($('#kc_kode').val() || '').trim(), uraian: ($('#kc_uraian').val() || '').trim() };
    if (!payload.kode || !payload.uraian) return Swal.fire('Perhatian', 'Kode dan uraian klasifikasi tidak boleh kosong.', 'warning');

    Swal.fire({ title: 'Menyimpan...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        await localDB.kodeCustom.put(payload);
        const queueId = await localDB.antrianSync.put({ action: 'saveKodeCustom', payload, status: 'pending' });
        let savedOnline = false;
        if (isAppOnline()) {
            try {
                const response = await apiCall('saveKodeCustom', payload);
                savedOnline = Boolean(response && response.success);
                if (savedOnline && queueId !== undefined) await localDB.antrianSync.delete(queueId);
            } catch (error) {
                console.warn('[SiDiMAS] Kode custom menunggu sync:', error);
            }
        }
        $('#kc_id, #kc_kode, #kc_uraian').val('');
        await loadKodeCustomTable();
        Swal.fire({ icon: savedOnline ? 'success' : 'warning', title: savedOnline ? 'Tersimpan' : 'Tersimpan Lokal', text: savedOnline ? 'Kode klasifikasi tersimpan di Spreadsheet.' : 'Kode klasifikasi aman di lokal dan akan dicoba sync otomatis.', timer: 1500, showConfirmButton: false });
        if (!$('#page-buat').hasClass('hide')) loadKodeKlasifikasi();
    } catch (error) {
        Swal.fire('Error', 'Gagal menyimpan kode: ' + error.message, 'error');
    }
}

async function hapusKodeCustom(id) {
    Swal.fire({ title: 'Hapus Kode?', text: 'Kode ini akan dihapus dari sistem.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Ya, Hapus!' }).then(async result => {
        if (!result.isConfirmed) return;
        Swal.showLoading();
        try {
            const queueId = await localDB.antrianSync.put({ action: 'deleteKodeCustom', payload: { id }, status: 'pending' });
            await localDB.kodeCustom.delete(id);
            let deletedOnline = false;
            if (isAppOnline()) {
                try {
                    const response = await apiCall('deleteKodeCustom', { id });
                    deletedOnline = Boolean(response && response.success);
                    if (deletedOnline && queueId !== undefined) await localDB.antrianSync.delete(queueId);
                } catch (error) {
                    console.warn('[SiDiMAS] Penghapusan kode menunggu sync:', error);
                }
            }
            await loadKodeCustomTable();
            Swal.fire({ icon: deletedOnline ? 'success' : 'warning', title: deletedOnline ? 'Terhapus' : 'Dihapus Lokal', text: deletedOnline ? 'Kode dihapus lokal dan dari Spreadsheet.' : 'Penghapusan tersimpan lokal dan akan dicoba sync otomatis.', timer: 1500, showConfirmButton: false });
            if (!$('#page-buat').hasClass('hide')) loadKodeKlasifikasi();
        } catch (error) {
            Swal.fire('Error', 'Gagal menghapus kode: ' + error.message, 'error');
        }
    });
}
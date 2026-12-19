/* --- AUTHENTICATION & SESSION --- */
function checkSession() {
    const user = localStorage.getItem('sidimas_user');
    const role = localStorage.getItem('sidimas_role') || 'admin'; // Default to admin for older sessions

    if (user) {
        $('.modal-backdrop').remove(); $('body').removeClass('modal-open');
        $('#view-login').addClass('hide').css('display', 'none');
        $('#view-dashboard').removeClass('hide');

        // Set identitas default
        $('#lblNama').text(localStorage.getItem('sidimas_nama') || user);
        // Set class role pada body untuk kontrol CSS styling
        $('body').removeClass('role-kepsek role-staff role-admin').addClass('role-' + role);

        if (role === 'staff') {
            $('#lblRole').text('Staf Lokal');
            $('.admin-only, .kepsek-only').hide().addClass('hide').css('display', 'none');
            $('.staff-only, .non-kepsek').show().removeClass('hide').css('display', '');
            $('[onclick^="delSurat("]').hide().addClass('hide'); // Sembunyikan tombol hapus untuk staf
            $('#btnTambahSuratMasuk, #btnTambahSuratKeluar').show().removeClass('hide');
        } else if (role === 'kepsek') {
            $('#lblRole').text('Kepala Sekolah');
            $('.admin-only, .staff-only, .non-kepsek').hide().addClass('hide').css('display', 'none');
            $('.kepsek-only').show().removeClass('hide').css('display', '');
            $('#btnTambahSuratMasuk, #btnTambahSuratKeluar').hide().addClass('hide'); // Sembunyikan tambah surat di agenda
        } else {
            // Admin
            $('#lblRole').text('Admin Lokal');
            $('.kepsek-only, .staff-only').hide().addClass('hide').css('display', 'none');
            $('.admin-only, .non-kepsek').show().removeClass('hide').css('display', '');
            $('#btnTambahSuratMasuk, #btnTambahSuratKeluar').show().removeClass('hide');
            if (typeof isElectron !== 'undefined' && isElectron) {
                $('.admin-only').show();
            } else {
                $('.admin-only:not(.offline-only)').show();
            }
        }

        if (typeof applyEnvironmentVisibility === 'function') {
            applyEnvironmentVisibility();
        }

        // Segera render tabel kendali dari cache lokal agar tidak ada loading berputar
        if (role === 'kepsek') {
            if (typeof loadKendaliSuratTable === 'function') loadKendaliSuratTable('kepsek');
        } else {
            if (typeof loadKendaliSuratTable === 'function') loadKendaliSuratTable('staf');
        }

        if ($('#view-dashboard').is(':visible')) {
            nav('home');
        }

        // Cek cache saat sesi lama dibuka kembali (buka ulang tab/browser)
        // Jika sudah > 6 jam, tarik data terbaru dari Spreadsheet di background
        setTimeout(() => {
            if (typeof autoRefreshOnlineCache === 'function') autoRefreshOnlineCache(false);
            if (typeof refreshInboxBadge === 'function') refreshInboxBadge();
            if (typeof updateKendaliBadge === 'function') updateKendaliBadge();
            if (typeof updateSopTabUI === 'function') updateSopTabUI();
        }, 1500);
    } else {
        $('#view-dashboard').addClass('hide');
        $('#view-login').removeClass('hide').css('display', 'flex');
    }
}

function getCredentials() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem('sidimas_credentials') || 'null');
    } catch (e) { }

    const cfg = (typeof window !== 'undefined' && window.APP_CONFIG)
        ? window.APP_CONFIG
        : ((typeof APP_CONFIG !== 'undefined') ? APP_CONFIG : null);

    const adminU = (saved && saved.username) || (cfg && cfg.admin && cfg.admin.username) || (cfg && cfg.LOGIN_USERNAME) || 'admin-sman15tebo';
    const adminP = (saved && saved.password) || (cfg && cfg.admin && cfg.admin.password) || (cfg && cfg.LOGIN_PASSWORD) || 'admin123';
    const staffU = (cfg && cfg.staff && cfg.staff.username) || (cfg && cfg.STAFF_USERNAME) || 'staf-sman15tebo';
    const staffP = (cfg && cfg.staff && cfg.staff.password) || (cfg && cfg.STAFF_PASSWORD) || 'staf123';
    const kepsekU = (saved && saved.kepsek_username) || (cfg && cfg.kepsek && cfg.kepsek.username) || (cfg && cfg.KEPSEK_USERNAME) || 'kepsek-sman15tebo';
    const kepsekP = (saved && saved.kepsek_password) || (cfg && cfg.kepsek && cfg.kepsek.password) || (cfg && cfg.KEPSEK_PASSWORD) || 'kepsek123';

    return {
        admin_u: adminU,
        admin_p: adminP,
        staff_u: staffU,
        staff_p: staffP,
        kepsek_u: kepsekU,
        kepsek_p: kepsekP,
        username: adminU,
        password: adminP
    };
}

async function prosesLogin(e) {
    e.preventDefault();
    const u = $('#u').val().trim();
    const p = $('#p').val();

    if (isAppOnline()) {
        // VERSI ONLINE WEB: Wajib hanya mengambil dan memvalidasi langsung dari Spreadsheet
        setBtnLoading('#btnLogin', true, 'Memverifikasi via Spreadsheet Cloud...');
        try {
            const loginRes = await apiCall('checkLogin', { u, p });
            if (loginRes && loginRes.status) {
                // Role diambil murni dari data sheet Users di Spreadsheet
                const rawRole = String(loginRes.role || '').toLowerCase().trim();
                let role = 'staff';
                if (rawRole === 'admin' || rawRole.includes('admin')) {
                    role = 'admin';
                } else if (rawRole === 'kepsek' || rawRole.includes('kepala')) {
                    role = 'kepsek';
                } else if (rawRole === 'staff' || rawRole === 'staf' || rawRole === 'user' || rawRole === 'guru') {
                    role = 'staff';
                } else {
                    role = rawRole || 'staff';
                }

                localStorage.setItem('sidimas_user', u);
                localStorage.setItem('sidimas_role', role);
                localStorage.setItem('sidimas_nama', loginRes.nama || u);

                // Langsung masuk ke Dashboard seketika tanpa memblokir layar login
                $('#view-login').fadeOut(250, function () {
                    $(this).addClass('hide').css('display', 'none');
                    $('#view-dashboard').removeClass('hide').hide().fadeIn(250);
                    checkSession();
                });

                // Otomatis tarik data pengaturan & data operasional terbaru dari server
                setTimeout(() => {
                    invalidateCache();
                    if (typeof loadSettingsFromDB === 'function') {
                        loadSettingsFromDB();
                    }
                    if (typeof autoRefreshOnlineCache === 'function') {
                        autoRefreshOnlineCache(true);
                    }
                }, 300);
            } else {
                Swal.fire('Login Gagal', loginRes.message || 'Username atau Password salah di Spreadsheet!', 'error');
            }
        } catch (err) {
            Swal.fire('Error Koneksi', 'Gagal menghubungi server Spreadsheet. Pastikan internet aktif.', 'error');
        } finally {
            setBtnLoading('#btnLogin', false, 'Masuk Aplikasi');
        }
    } else {
        // VERSI OFFLINE DESKTOP: Mengambil Kredensial terbaru dari config-offline / override
        setBtnLoading('#btnLogin', true, 'Memverifikasi Lokal...');
        if (typeof window.sidimas !== 'undefined' && typeof window.sidimas.getOfflineConfig === 'function') {
            try {
                const latestCfg = await window.sidimas.getOfflineConfig();
                if (latestCfg) window.APP_CONFIG = latestCfg;
            } catch (_) { }
        }
        setTimeout(() => {
            setBtnLoading('#btnLogin', false, 'Masuk Aplikasi');
            const cred = getCredentials();
            const uTrim = u.trim();
            const pTrim = (p || '').trim();
            let role = '';

            // HANYA memeriksa kredensial dari config-offline.js
            if (uTrim === cred.admin_u && pTrim === cred.admin_p) {
                role = 'admin';
            } else if (uTrim === cred.kepsek_u && pTrim === cred.kepsek_p) {
                role = 'kepsek';
            } else if (uTrim === cred.staff_u && pTrim === cred.staff_p) {
                role = 'staff';
            }

            if (role !== '') {
                localStorage.setItem('sidimas_user', uTrim);
                localStorage.setItem('sidimas_role', role);
                let namaTampil = uTrim;
                if (role === 'admin') namaTampil = 'Administrator';
                else if (role === 'kepsek') namaTampil = 'Kepala Sekolah';
                else if (role === 'staff') namaTampil = 'Staf Administrasi';
                localStorage.setItem('sidimas_nama', namaTampil);

                $('#view-login').fadeOut(300, function () {
                    $(this).addClass('hide').css('display', 'none');
                    $('#view-dashboard').removeClass('hide').hide().fadeIn(300);
                    checkSession();
                });
            } else {
                Swal.fire('Login Gagal', 'Username atau Password salah! Periksa konfigurasi akun di file config-offline.js.', 'error');
            }
        }, 300);
    }
}


function doLogout() {
    Swal.fire({ title: 'Logout?', text: 'Keluar dari aplikasi?', icon: 'question', showCancelButton: true, confirmButtonText: 'Ya, Keluar' }).then(r => {
        if (r.isConfirmed) {
            localStorage.removeItem('sidimas_user');
            localStorage.removeItem('sidimas_role');
            localStorage.removeItem('sidimas_role');
            localStorage.removeItem('sidimas_nama');

            $('#view-dashboard').addClass('hide');
            $('#view-login').removeClass('hide').css('display', 'flex').hide().fadeIn(300);
            $('#u').val(''); $('#p').val(''); dbMasuk = []; dbKeluar = [];
        }
    });
}

function togglePass() { const x = document.getElementById("p"); x.type = (x.type === "password") ? "text" : "password"; }

// VARIABEL GLOBAL CROPPER
let cropperInstance = null;
let currentLogoTarget = 1; // Untuk membedakan logo instansi (1) atau sekolah (2)

// MUNCULKAN MODAL CROPPER SAAT FILE DIPILIH
$('#fLogo1').on('change', function (e) {
    if (e.target.files && e.target.files.length > 0) {
        currentLogoTarget = 1;
        $('#delLogo1').val('0');
        siapkanCropper(e.target.files[0]);
    }
});
$('#fLogo2').on('change', function (e) {
    if (e.target.files && e.target.files.length > 0) {
        currentLogoTarget = 2;
        $('#delLogo2').val('0');
        siapkanCropper(e.target.files[0]);
    }
});

// FUNGSI UNTUK MEMBACA GAMBAR DAN MEMBUKA MODAL
function siapkanCropper(file) {
    const reader = new FileReader();
    reader.onload = function (event) {
        $('#imageToCrop').attr('src', event.target.result);
        new bootstrap.Modal(document.getElementById('modalCrop')).show();
    };
    reader.readAsDataURL(file);
}

// INISIALISASI CROPPER SAAT MODAL TERBUKA
document.getElementById('modalCrop').addEventListener('shown.bs.modal', function () {
    const image = document.getElementById('imageToCrop');
    if (cropperInstance) cropperInstance.destroy(); // Bersihkan cropper lama jika ada

    cropperInstance = new Cropper(image, {
        aspectRatio: 1 / 1, // Kunci rasio crop 1:1 (Kotak sempurna)
        viewMode: 1,        // Jangan biarkan kotak crop keluar dari batas gambar
        background: false,  // Penting agar PNG dengan background transparan mudah dilihat
    });
});

// HANCURKAN CROPPER SAAT MODAL DITUTUP
document.getElementById('modalCrop').addEventListener('hidden.bs.modal', function () {
    if (cropperInstance) { cropperInstance.destroy(); cropperInstance = null; }
    $('#imageToCrop').attr('src', '');
    // Reset input file jika user batal nge-crop
    if ($('#b64Logo' + currentLogoTarget).val() === "") {
        $('#fLogo' + currentLogoTarget).val('');
    }
});

// AKSI TOMBOL POTONG & SIMPAN DI DALAM MODAL
$('#btnCropSave').on('click', function () {
    if (!cropperInstance) return;

    // KOMPRESI: Resolusi kanvas menjadi 250x250 piksel sesuai permintaan user.
    // Peringatan Base64 ditiadakan agar bisa memproses logo kaya warna tanpa batasan kaku.
    const canvas = cropperInstance.getCroppedCanvas({
        width: 250,
        height: 250,
        fillColor: 'transparent' // Mempertahankan background transparan PNG
    });

    // Ekspor ke format PNG
    const base64Data = canvas.toDataURL('image/png');

    // Lempar data ke form pengaturan
    if (currentLogoTarget === 1) {
        $('#previewLogo1').attr('src', base64Data).removeClass('hide').show();
        $('#btnHapusLogo1').removeClass('hide');
        $('#b64Logo1').val(base64Data); // Simpan Base64 ke hidden input
    } else {
        $('#previewLogo2').attr('src', base64Data).removeClass('hide').show();
        $('#btnHapusLogo2').removeClass('hide');
        $('#b64Logo2').val(base64Data); // Simpan Base64 ke hidden input
    }

    // Tutup modal
    bootstrap.Modal.getInstance(document.getElementById('modalCrop')).hide();

    // Perbarui Live Pratinjau Kop Surat secara real-time
    if (typeof updateLiveKopPreview === 'function') {
        updateLiveKopPreview();
    }
});

// SESUAIKAN FUNGSI HAPUS PREVIEW
function hapusPreview(no) {
    $('#fLogo' + no).val('');
    $('#b64Logo' + no).val(''); // Kosongkan data crop
    $('#previewLogo' + no).addClass('hide').hide().attr('src', '');
    $('#btnHapusLogo' + no).addClass('hide').hide();
    $('#delLogo' + no).val('1');

    // Perbarui Live Pratinjau Kop Surat secara real-time
    if (typeof updateLiveKopPreview === 'function') {
        updateLiveKopPreview();
    }
}

// UBAH FUNGSI simpanSetting AGAR MENGGUNAKAN DATA CROP MANUAL & DATABASE SQLITE
async function simpanSetting(e) {
    if (e && e.preventDefault) e.preventDefault();
    Swal.fire({ title: 'Menyimpan Pengaturan...', allowOutsideClick: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });

    let d = {};
    if (e && e.target) {
        try {
            const fd = new FormData(e.target);
            d = Object.fromEntries(fd);
        } catch (err) { }
    }

    // Pastikan kode lembaga juga terbaca (termasuk jika dikosongkan)
    const inKodeLembagaEl = $('#inKodeLembaga');
    if (inKodeLembagaEl.length) {
        d.kodeLembaga = (inKodeLembagaEl.val() || '').trim();
    }

    // Ambil base64 hasil crop manual
    const b64_1 = $('#b64Logo1').val();
    const b64_2 = $('#b64Logo2').val();

    // Jika ada hasil crop, kirim. Jika tidak, cek apakah admin minta hapus logo
    if (b64_1) { d.b64_instansi = b64_1; } else if ($('#delLogo1').val() === '1') { d.b64_instansi = "DEL"; }
    if (b64_2) { d.b64_sekolah = b64_2; } else if ($('#delLogo2').val() === '1') { d.b64_sekolah = "DEL"; }

    // Gabungkan dari localDB lalu ditimpa cache terbaru agar tidak memakai snapshot lama
    let dbSettings = {};
    try {
        if (localDB && localDB.appSettings) {
            const rows = await localDB.appSettings.toArray();
            if (rows && rows.length > 0) {
                const found = rows.find(r => r.id === 'config');
                if (found && found.data) {
                    dbSettings = typeof found.data === 'string' ? JSON.parse(found.data) : found.data;
                }
            }
        }
    } catch (err) { }

    let lsSettings = {};
    try {
        const cached = localStorage.getItem('sidimas_settings');
        if (cached) lsSettings = JSON.parse(cached) || {};
    } catch (err) { }

    let s = { ...dbSettings, ...lsSettings };

    // Update local object mapped to API format
    if (d.namaInstansi !== undefined) s.nama_instansi = d.namaInstansi;
    if (d.namaOpd !== undefined) s.nama_opd = d.namaOpd;
    if (d.namaSekolah !== undefined) s.nama_sekolah = d.namaSekolah;
    if (d.alamatSekolah !== undefined) s.alamat_sekolah = d.alamatSekolah;
    if (d.emailSekolah !== undefined) s.email_sekolah = d.emailSekolah;
    if (d.webSekolah !== undefined) s.website_sekolah = d.webSekolah;
    if (d.telpSekolah !== undefined) s.telp_sekolah = d.telpSekolah;
    if (d.waAdmin !== undefined) s.wa_admin = d.waAdmin;
    if (d.warnaAplikasi) s.app_color = d.warnaAplikasi;
    if (d.warnaAplikasi2) s.app_color2 = d.warnaAplikasi2;
    if (d.warnaAplikasi3) s.app_color3 = d.warnaAplikasi3;
    if (d.kepsekNama !== undefined) s.kepsek_nama = d.kepsekNama;
    if (d.kepsekNip !== undefined) s.kepsek_nip = d.kepsekNip;
    if (d.kepsekPangkat !== undefined) s.kepsek_pangkat = d.kepsekPangkat;
    if (d.kotaSurat !== undefined) s.kota_surat = d.kotaSurat;
    if (d.npsnSekolah !== undefined) s.npsn_sekolah = d.npsnSekolah;
    if (d.kodeLembaga !== undefined) s.kode_lembaga = d.kodeLembaga;
    if (d.linkExec !== undefined) s.link_exec = d.linkExec;

    if (d.b64_instansi === 'DEL') s.logo_instansi = "";
    else if (d.b64_instansi) s.logo_instansi = d.b64_instansi;

    if (d.b64_sekolah === 'DEL') s.logo_sekolah = "";
    else if (d.b64_sekolah) s.logo_sekolah = d.b64_sekolah;

    const online = typeof isAppOnline === 'function' && isAppOnline();
    if (online) {
        try {
            const response = await apiCall('saveSettings', d);
            if (!response || response.success !== true) {
                throw new Error(response && response.message || 'Spreadsheet tidak mengonfirmasi penyimpanan pengaturan.');
            }
            // Tarik ulang data aktual dari Spreadsheet untuk memastikan UI & cache 100% sinkron
            try {
                const verifyRes = await apiCall('getSettings');
                const serverData = (verifyRes && verifyRes.success === true && verifyRes.data)
                    ? verifyRes.data
                    : ((verifyRes && verifyRes.success === undefined && typeof verifyRes === 'object' && verifyRes.nama_sekolah !== undefined) ? verifyRes : null);
                if (serverData && typeof serverData === 'object') {
                    s = { ...s, ...serverData };
                }
            } catch (pullErr) {
                console.warn('[SiDiMAS] Pengaturan tersimpan, konfirmasi ulang tertunda:', pullErr);
            }
            if (typeof invalidateCache === 'function') invalidateCache();
        } catch (error) {
            Swal.close();
            Swal.fire({
                icon: 'error',
                title: 'Gagal Menyimpan ke Spreadsheet',
                text: error.message || String(error)
            });
            return;
        }
    } else if (!isElectron) {
        Swal.close();
        Swal.fire({
            icon: 'error',
            title: 'Koneksi Spreadsheet Tidak Tersedia',
            text: 'Pengaturan web tidak disimpan hanya di browser. Periksa koneksi dan coba lagi.'
        });
        return;
    }

    // Sinkronkan cache browser & IndexedDB agar pembacaan berikutnya selalu konsisten.
    if (typeof localDB !== 'undefined' && localDB && localDB.appSettings) {
        try {
            const dbPayload = (!online && isElectron) ? JSON.stringify(s) : s;
            await localDB.appSettings.put({ id: 'config', data: dbPayload });
        } catch (err) {
            if (!online && isElectron) {
                Swal.close();
                Swal.fire('Gagal Menyimpan Pengaturan Offline', err.message || String(err), 'error');
                return;
            }
        }
    }

    // Jalur antrean hanya untuk aplikasi desktop offline.
    if (!online && isElectron) {
        try {
            await localDB.antrianSync.put({ action: 'saveSettings', payload: d, status: 'pending' });
        } catch (err) {
            Swal.close();
            Swal.fire('Gagal Menyimpan Pengaturan Offline', err.message || String(err), 'error');
            return;
        }
    }

    renderAppAttributes(s);
    $('#b64Logo1').val(''); $('#b64Logo2').val('');
    $('#delLogo1').val('0'); $('#delLogo2').val('0');

    Swal.close();
    Swal.fire({
        icon: 'success',
        title: online ? 'Tersimpan ke Spreadsheet' : 'Tersimpan di Komputer',
        text: online
            ? 'Pengaturan dan logo berhasil disimpan ke database bersama.'
            : 'Pengaturan dan logo berhasil disimpan di database offline.',
        timer: 1800,
        showConfirmButton: false
    });
}

/* --- KELOLA KREDENSIAL LOGIN LOKAL --- */
function loadKredensialForm() {
    if (!$('#inCredUser').length) return;
    const cred = getCredentials();
    $('#inCredUser').val(cred.username);
    $('#inCredPass').val('');
    $('#inCredPassBaru').val('');
    $('#inCredPassKonfirm').val('');
}

function simpanKredensial(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!$('#inCredUser').length) return;
    const userBaru = ($('#inCredUser').val() || '').trim();
    const passLama = $('#inCredPass').val() || '';
    const passBaru = $('#inCredPassBaru').val() || '';
    const passKonfirm = $('#inCredPassKonfirm').val() || '';

    // Validasi password lama
    const cred = getCredentials();
    if (passLama !== cred.password) {
        Swal.fire('Gagal', 'Password lama yang Anda masukkan salah!', 'error'); return;
    }
    if (!userBaru) {
        Swal.fire('Gagal', 'Username tidak boleh kosong!', 'error'); return;
    }
    if (passBaru.length < 4) {
        Swal.fire('Gagal', 'Password baru minimal 4 karakter!', 'error'); return;
    }
    if (passBaru !== passKonfirm) {
        Swal.fire('Gagal', 'Konfirmasi password baru tidak cocok!', 'error'); return;
    }

    localStorage.setItem('sidimas_credentials', JSON.stringify({ username: userBaru, password: passBaru }));
    Swal.fire({
        icon: 'success',
        title: 'Kredensial Disimpan!',
        html: `Username: <b>${userBaru}</b><br>Password baru berhasil diatur.<br><br>
               <small class="text-muted">Gunakan kredensial baru ini saat login berikutnya.</small>`
    });
    $('#inCredPass').val(''); $('#inCredPassBaru').val(''); $('#inCredPassKonfirm').val('');
}


function compressImageForUpload(file) {
    return new Promise(res => {
        if (!file) res(null);
        const r = new FileReader();
        r.onload = e => {
            const i = new Image();
            i.onload = () => {
                const canvas = document.createElement('canvas');
                let width = i.width; let height = i.height; const maxDim = 1000;
                if (width > height) { if (width > maxDim) { height *= maxDim / width; width = maxDim; } } else { if (height > maxDim) { width *= maxDim / height; height = maxDim; } }
                canvas.width = width; canvas.height = height; canvas.getContext('2d').drawImage(i, 0, 0, width, height);
                res(canvas.toDataURL('image/jpeg', 0.7));
            }; i.src = e.target.result;
        }; r.readAsDataURL(file);
    });
}

function processFile(id) {
    return new Promise(resolve => {
        const input = document.getElementById(id); const file = input.files[0]; if (!file) { resolve(null); return; }
        if (!file.type.match(/image.*/)) {
            if (file.size > 500 * 1024) {
                Swal.fire({ icon: 'warning', title: 'File Terlalu Besar', text: 'Maksimal 500KB', target: '#modalSurat' });
                resolve(null); return;
            }
            const r = new FileReader(); r.onload = e => resolve({ name: file.name, mimeType: file.type, data: e.target.result.split(',')[1] }); r.readAsDataURL(file);
        } else {
            compressImageForUpload(file).then(base64 => { resolve({ name: file.name.replace(/\.[^/.]+$/, "") + ".jpg", mimeType: "image/jpeg", data: base64.split(',')[1] }); });
        }
    });
}



function doBackup() {
    Swal.fire({ title: 'Backup Online?', text: "Data akan disalin ke Spreadsheet baru di Google Drive (memerlukan koneksi ke GAS).", icon: 'info', showCancelButton: true, confirmButtonText: 'Ya, Backup Online', cancelButtonText: 'Batal' }).then((result) => {
        if (result.isConfirmed) {
            setBtnLoading('#btnBackupOnline', true, 'Memproses...');
            apiCall('backupDatabase').then(r => {
                setBtnLoading('#btnBackupOnline', false, 'Backup ke Spreadsheet');
                if (r.success) { Swal.fire({ title: 'Backup Berhasil!', html: `File tersimpan di Google Drive folder Arsip.<br><a href="${r.url}" target="_blank" class="btn btn-sm btn-primary mt-2">Buka File Backup</a>`, icon: 'success' }); } else { Swal.fire('Gagal Backup', r.message, 'error'); }
            }).catch(e => { setBtnLoading('#btnBackupOnline', false, 'Backup ke Spreadsheet'); Swal.fire('Error', 'Tidak dapat terhubung ke server. Pastikan Link GAS sudah diisi di Pengaturan.', 'error'); });
        }
    });
}

/* --- BACKUP & RESTORE OFFLINE (LOKAL) --- */
async function exportOfflineBackup() {
    setBtnLoading('#btnBackupLokal', true, 'Memproses...');
    try {
        const safeRead = async (table) => (table ? await table.toArray() : []);
        const suratMasuk = await safeRead(localDB.suratMasuk);
        const suratKeluar = await safeRead(localDB.suratKeluar);
        const suratEksternal = await safeRead(localDB.suratEksternal);
        const kendaliSurat = await safeRead(localDB.kendaliSurat);
        const kodeCustom = await safeRead(localDB.kodeCustom);
        const pegawai = await safeRead(localDB.pegawai);
        const siswa = await safeRead(localDB.siswa);
        const antrianSync = await safeRead(localDB.antrianSync);
        const appSettingsRows = await safeRead(localDB.appSettings);

        let settingsObj = {};
        try { settingsObj = JSON.parse(localStorage.getItem('sidimas_settings') || '{}'); } catch (_) { }
        const cfgRow = appSettingsRows.find(r => r && r.id === 'config');
        if (cfgRow && cfgRow.data) {
            try {
                const dbSettings = typeof cfgRow.data === 'string' ? JSON.parse(cfgRow.data) : cfgRow.data;
                settingsObj = { ...settingsObj, ...dbSettings };
            } catch (_) { }
        }

        // Buat objek backup lengkap
        const backupData = {
            _meta: {
                app: 'SiDiMAS',
                version: '4.1',
                tanggalBackup: new Date().toISOString(),
                keterangan: 'File backup lengkap SiDiMAS. Gunakan fitur Restore untuk memulihkan.'
            },
            settings: settingsObj,
            suratMasuk,
            suratKeluar,
            suratEksternal,
            kendaliSurat,
            kodeCustom,
            pegawai,
            siswa,
            antrianSync
        };

        // Konversi ke JSON dan buat link download
        const jsonStr = JSON.stringify(backupData, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const dNow = new Date();
        const timestamp = `${dNow.getFullYear()}-${String(dNow.getMonth() + 1).padStart(2, '0')}-${String(dNow.getDate()).padStart(2, '0')}_${String(dNow.getHours()).padStart(2, '0')}-${String(dNow.getMinutes()).padStart(2, '0')}`;

        const a = document.createElement('a');
        a.href = url;
        a.download = `BACKUP_SIDIMAS_${timestamp}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        setBtnLoading('#btnBackupLokal', false, 'Backup Lokal (.json)');
        Swal.fire({
            icon: 'success',
            title: 'Backup Berhasil!',
            html: `File <b>BACKUP_SIDIMAS_${timestamp}.json</b> telah diunduh (${suratMasuk.length} surat masuk, ${suratKeluar.length} surat keluar, ${pegawai.length} pegawai, ${siswa.length} siswa).<br>
                   <small class="text-muted">Simpan file ini di tempat yang aman untuk keperluan restore.</small>`,
        });
    } catch (err) {
        setBtnLoading('#btnBackupLokal', false, 'Backup Lokal (.json)');
        Swal.fire('Gagal Backup', 'Terjadi kesalahan: ' + err.message, 'error');
    }
}

function triggerImport() {
    document.getElementById('inputFileRestore').click();
}

async function importOfflineBackup(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Reset input file agar bisa dipilih lagi nanti
    event.target.value = '';

    const reader = new FileReader();
    reader.onload = async function (e) {
        try {
            const data = JSON.parse(e.target.result);

            // Validasi apakah ini file backup SiDiMAS yang valid
            if (!data._meta || data._meta.app !== 'SiDiMAS') {
                Swal.fire('File Tidak Valid', 'File yang dipilih bukan file backup SiDiMAS yang valid.', 'error');
                return;
            }

            const tglBackup = new Date(data._meta.tanggalBackup).toLocaleString('id-ID');
            const jmlMasuk = (data.suratMasuk || []).length;
            const jmlKeluar = (data.suratKeluar || []).length;

            // Konfirmasi sebelum restore
            const konfirm = await Swal.fire({
                icon: 'warning',
                title: 'Restore Data?',
                html: `File backup dari: <b>${tglBackup}</b><br><br>
                       Berisi: <b>${jmlMasuk} Surat Masuk</b> & <b>${jmlKeluar} Surat Keluar</b><br><br>
                       <span class="text-danger fw-bold">⚠️ Semua data lokal saat ini akan ditimpa!</span>`,
                showCancelButton: true,
                confirmButtonColor: '#dc3545',
                confirmButtonText: 'Ya, Restore Sekarang',
                cancelButtonText: 'Batal'
            });

            if (!konfirm.isConfirmed) return;

            Swal.fire({ title: 'Sedang Restore...', text: 'Mohon tunggu, jangan tutup aplikasi.', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

            // 1. Pulihkan seluruh tabel lokal dari backup
            const restoreTable = async (table, rows) => {
                if (!table || !Array.isArray(rows)) return;
                await table.clear();
                if (rows.length > 0) await table.bulkPut(rows);
            };
            await restoreTable(localDB.suratMasuk, data.suratMasuk || []);
            await restoreTable(localDB.suratKeluar, data.suratKeluar || []);
            await restoreTable(localDB.suratEksternal, data.suratEksternal || []);
            await restoreTable(localDB.kendaliSurat, data.kendaliSurat || []);
            await restoreTable(localDB.kodeCustom, data.kodeCustom || []);
            await restoreTable(localDB.pegawai, data.pegawai || []);
            await restoreTable(localDB.siswa, data.siswa || []);
            await localDB.antrianSync.clear();

            // 3. Restore pengaturan ke localStorage dan localDB.appSettings
            if (data.settings) {
                localStorage.setItem('sidimas_settings', JSON.stringify(data.settings));
                if (localDB.appSettings) {
                    await localDB.appSettings.put({ id: 'config', data: JSON.stringify(data.settings) });
                }
                renderAppAttributes(data.settings);
            }

            Swal.close();
            Swal.fire({
                icon: 'success',
                title: 'Restore Berhasil!',
                html: `Data berhasil dipulihkan:<br>
                       ✅ <b>${jmlMasuk}</b> Surat Masuk<br>
                       ✅ <b>${jmlKeluar}</b> Surat Keluar<br><br>
                       <small>Tampilan akan disegarkan...</small>`,
                timer: 2500,
                timerProgressBar: true,
                showConfirmButton: false
            }).then(() => {
                nav('home');
                if (typeof refreshTable === 'function') {
                    refreshTable('masuk');
                    refreshTable('keluar');
                }
                if (typeof loadDataReferensi === 'function') loadDataReferensi();
                if (typeof loadKendaliSuratTable === 'function') loadKendaliSuratTable();
            });

        } catch (err) {
            Swal.fire('Error Restore', 'Gagal membaca file backup: ' + err.message, 'error');
        }
    };
    reader.readAsText(file);
}


function modalInstal() {
    Swal.fire({
        title: 'Info',
        text: 'Sistem Aplikasi offline sudah terinstal.',
        icon: 'info',
        confirmButtonText: 'Tutup',
        confirmButtonColor: 'var(--main-color)'
    });
}

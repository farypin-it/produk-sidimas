
function buildDocxFromDataObj(zip, dataObj, templateName, sKop) {
    const doc = new window.docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
        nullGetter: function (part) {
            if (!part.module) { return ""; }
            if (part.module === "rawxml") { return ""; }
            return "";
        }
    });

    const tags = { ...dataObj };

    const acronyms = new Set(['SMA', 'SMAN', 'SMK', 'SMKN', 'MA', 'MAN', 'SMP', 'SMPN', 'SD', 'SDN', 'MI', 'MTS', 'SLB', 'UPTD', 'TU', 'DKI', 'DIY', 'NTB', 'NTT']);
    const toTitleCaseSmart = (raw) => {
        const str = String(raw || '').trim();
        if (!str) return '';
        if (str !== str.toUpperCase()) return str;
        return str.split(/\s+/).map(w => {
            const clean = w.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
            if (acronyms.has(clean)) return w.toUpperCase();
            if (/^\d+$/.test(w)) return w;
            return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
        }).join(' ');
    };
    const extractInstansiDaerah = (namaInstansi) => {
        let s = String(namaInstansi || '').trim();
        s = s.replace(/^PEMERINTAH\s+/i, '').trim();
        return toTitleCaseSmart(s);
    };
    const deriveWilayahSekolah = (s, data) => {
        if (data && data.wilayahSekolah && String(data.wilayahSekolah).trim() !== '') {
            return String(data.wilayahSekolah).trim();
        }
        if (s && s.wilayah_sekolah && String(s.wilayah_sekolah).trim() !== '') {
            return String(s.wilayah_sekolah).trim();
        }
        const addr = String((s && s.alamat_sekolah) || '').trim();
        const kecMatch = addr.match(/Kec(?:amatan)?\.?\s+([^,]+)/i);
        const kabMatch = addr.match(/Kab(?:upaten)?\.?\s+([^,]+)/i);
        const provMatch = addr.match(/Prov(?:insi)?\.?\s+([^,\d]+)/i);
        const parts = [];
        if (kecMatch) parts.push('Kecamatan ' + kecMatch[1].trim());
        if (kabMatch) parts.push('Kabupaten ' + kabMatch[1].trim());
        else if (s && s.kota_surat) parts.push('Kabupaten ' + String(s.kota_surat).trim());
        if (provMatch) parts.push('Provinsi ' + provMatch[1].replace(/kode\s*pos.*$/i, '').trim());
        else if (s && s.nama_instansi && /prov/i.test(s.nama_instansi)) parts.push(extractInstansiDaerah(s.nama_instansi));
        return parts.join(', ') || extractInstansiDaerah((s && s.nama_instansi) || '') || (s && s.kota_surat) || '';
    };

    tags['NAMA_INSTANSI'] = (sKop.nama_instansi || "").toUpperCase();
    tags['NAMA_OPD'] = (sKop.nama_opd || "").toUpperCase();
    tags['NAMA_SEKOLAH'] = (sKop.nama_sekolah || "").toUpperCase();
    tags['NAMA_SEKOLAH_TITLE'] = toTitleCaseSmart(sKop.nama_sekolah || "");
    tags['INSTANSI_DAERAH'] = extractInstansiDaerah(sKop.nama_instansi || "");
    tags['WILAYAH_SEKOLAH'] = deriveWilayahSekolah(sKop, dataObj);
    tags['ALAMAT_SEKOLAH'] = sKop.alamat_sekolah || "";
    tags['EMAIL_SEKOLAH'] = sKop.email_sekolah || "";
    tags['WEBSITE_SEKOLAH'] = sKop.website_sekolah || "";
    tags['KOTA_SURAT'] = sKop.kota_surat || "";
    tags['KODE_LEMBAGA'] = sKop.kode_lembaga || "";
    tags['NPSN_SEKOLAH'] = dataObj.npsnSekolah || sKop.npsn_sekolah || "-";

    tags['NOMOR_SURAT'] = dataObj.nomorFull || (document.getElementById('previewNomor') ? document.getElementById('previewNomor').innerText : '');
    tags['SIFAT'] = dataObj.sifatSurat || '';
    tags['LAMPIRAN'] = dataObj.lampiranSurat || '';
    tags['PERIHAL'] = dataObj.perihal || '';
    tags['TANGGAL_SURAT'] = dataObj.tanggalSuratFull || '';
    tags['TANGGAL_SAJA'] = dataObj.tanggalSaja || '';
    tags['TEMPAT_TITIMANGSA'] = sKop.kota_surat || 'Tempat';

    tags['TUJUAN_NAMA'] = dataObj.tujuanNama || '';
    tags['TUJUAN_BIDANG'] = dataObj.tujuanBidang || dataObj.tujuanJabatan || '';
    tags['TUJUAN_TEMPAT'] = dataObj.tujuanTempat || dataObj.tujuanAlamat || '';

    tags['ISI_UMUM'] = dataObj.isiUmum || dataObj.isiSurat || '';
    tags['ISI_PENUTUP'] = dataObj.isiPenutup || '';
    tags['SK_MENIMBANG'] = dataObj.skMenimbang || '';
    tags['SK_MENGINGAT'] = dataObj.skMengingat || '';
    tags['SK_MENETAPKAN'] = dataObj.skMenetapkan || '';

    const isAn = dataObj.useAtasNama === 'on';
    tags['TTD_NAMA'] = isAn ? (dataObj.anNama || '') : (dataObj.ttdNama || sKop.kepsek_nama || '');
    tags['TTD_NIP'] = isAn ? (dataObj.anNip || '') : (dataObj.ttdNip || sKop.kepsek_nip || '');
    tags['TTD_PANGKAT'] = isAn ? (dataObj.anPangkat || '') : (dataObj.ttdPangkat || sKop.kepsek_pangkat || '');
    tags['TTD_JABATAN'] = isAn ? ('a.n. Kepala Sekolah' + (dataObj.anJabatan ? ', ' + dataObj.anJabatan : '')) : 'Kepala Sekolah';
    tags['TTD_JABATAN_UPPER'] = isAn ? ('a.n. Kepala Sekolah' + (dataObj.anJabatan ? ', ' + dataObj.anJabatan : '')) : 'KEPALA SEKOLAH,';
    tags['TTD_DINAMIS'] = '###TTD_DINAMIS###';
    tags['TTD_DINAMIS_TANGGAL'] = '###TTD_DINAMIS_TANGGAL###';
    tags['KOP_SURAT_DINAMIS'] = '###KOP_HALAMAN_2###';
    tags['TTE_QR'] = '###TTE_QR###';
    tags['QR_TTE'] = '###TTE_QR###';

    tags['TEMBUSAN'] = dataObj.tembusanSurat || dataObj.tembusan || '';

    tags['HARI_ACARA'] = dataObj.hariAcara || '';
    tags['TANGGAL_ACARA'] = dataObj.tglAcaraIndo || '';
    if (typeof formatHariRentangIndo === 'function' && dataObj.undanganTglMulai) {
        tags['HARI_ACARA_RENTANG'] = formatHariRentangIndo(dataObj.undanganTglMulai, dataObj.undanganTglSelesai);
        tags['TANGGAL_ACARA_RENTANG'] = formatRentangTglIndo(dataObj.undanganTglMulai, dataObj.undanganTglSelesai);
    }
    tags['WAKTU_ACARA'] = dataObj.waktuAcara || '';
    tags['TEMPAT_ACARA'] = dataObj.tempatAcara || '';
    tags['ACARA_DETAIL'] = dataObj.acaraDetail || '';
    tags['TUJUAN_JABATAN'] = dataObj.tujuanJabatan || dataObj.tujuanBidang || '';

    tags['JUDUL_TABEL'] = dataObj.judulTabel || '';
    tags['TABLE_LAMPIRAN'] = dataObj.dataTabelLampiran ? '###TABEL_LAMPIRAN###' : '';
    tags['TABLE_PENGANTAR'] = dataObj.pengantarIsi ? '###TABEL_PENGANTAR###' : '';

    tags['SPPD_ANGKUTAN'] = dataObj.sppdAngkutan || '';
    tags['SPPD_TUJUAN'] = dataObj.sppdTujuan || '';
    if (typeof formatTglIndo === 'function' && dataObj.sppdTglMulai) {
        tags['SPPD_TGL_MULAI'] = formatTglIndo(dataObj.sppdTglMulai);
        tags['SPPD_TGL_SELESAI'] = formatTglIndo(dataObj.sppdTglSelesai);
        tags['SPPD_TGL_RENTANG'] = formatRentangTglIndo(dataObj.sppdTglMulai, dataObj.sppdTglSelesai);
        tags['SPPD_HARI_RENTANG'] = formatHariRentangIndo(dataObj.sppdTglMulai, dataObj.sppdTglSelesai);
        tags['SPPD_HARI_MULAI'] = formatHariIndo(dataObj.sppdTglMulai);
        tags['SPPD_HARI_SELESAI'] = formatHariIndo(dataObj.sppdTglSelesai);
    }
    tags['SPPD_LAMA'] = dataObj.sppdLama || '';

    tags['SUKET_ISI'] = dataObj.suketIsi || '';
    tags['SISWA_NAMA'] = dataObj.siswaNama || '';
    tags['SISWA_NIS'] = dataObj.siswaNis || '';
    tags['SISWA_TTL'] = dataObj.siswaTtl || '';
    tags['SISWA_JK'] = dataObj.siswaJk || '';
    tags['SISWA_KELAS'] = dataObj.siswaKelas || '';
    tags['SISWA_ORTU'] = dataObj.siswaOrtu || '';
    tags['SISWA_KET'] = dataObj.siswaKet || '';
    tags['SISWA_ALAMAT'] = dataObj.siswaAlamat || '-';
    tags['SEKOLAH_TUJUAN'] = dataObj.sekolahTujuan || '-';
    tags['NO_SURAT_REKOMENDASI'] = dataObj.noSuratRekomendasi || '-';
    tags['SEBAB_PINDAH'] = dataObj.sebabPindah || 'Keinginan siswa dan persetujuan orang tua';
    tags['SISWA_MASUK_NAMA'] = dataObj.siswaMasukNama || '-';
    tags['SISWA_MASUK_TTL'] = dataObj.siswaMasukTtl || '-';
    tags['SISWA_MASUK_NISN'] = dataObj.siswaMasukNisn || '-';
    tags['SISWA_MASUK_JK'] = dataObj.siswaMasukJk || '-';
    tags['SISWA_MASUK_KELAS'] = dataObj.siswaMasukKelas || '-';
    tags['SEKOLAH_ASAL'] = dataObj.sekolahAsal || '-';
    tags['ALAMAT_SEKOLAH_ASAL'] = dataObj.alamatSekolahAsal || '-';
    tags['SISWA_MASUK_AYAH'] = dataObj.siswaMasukAyah || '-';
    tags['SISWA_MASUK_IBU'] = dataObj.siswaMasukIbu || '-';

    if (typeof formatHariIndo === 'function' && dataObj.sptMulai) {
        tags['SPT_HARI'] = formatHariIndo(dataObj.sptMulai);
        tags['SPT_TANGGAL'] = formatTglIndo(dataObj.sptMulai);
        tags['SPT_TGL_RENTANG'] = formatRentangTglIndo(dataObj.sptMulai, dataObj.sptSelesai);
        tags['SPT_HARI_RENTANG'] = formatHariRentangIndo(dataObj.sptMulai, dataObj.sptSelesai);
        tags['SPT_HARI_SELESAI'] = formatHariIndo(dataObj.sptSelesai);
        tags['SPT_TANGGAL_SELESAI'] = formatTglIndo(dataObj.sptSelesai);
    }
    tags['SPT_TEMPAT'] = dataObj.sptTempat || '';
    tags['SPT_WAKTU'] = dataObj.sptWaktu || '';

    tags['IZIN_ALASAN'] = dataObj.izinAlasan || '';
    if (typeof formatTglIndo === 'function' && dataObj.izinTglMulai) {
        tags['IZIN_TGL_MULAI'] = formatTglIndo(dataObj.izinTglMulai);
        tags['IZIN_TGL_SELESAI'] = formatTglIndo(dataObj.izinTglSelesai);
        tags['IZIN_TGL_RENTANG'] = formatRentangTglIndo(dataObj.izinTglMulai, dataObj.izinTglSelesai);
        tags['IZIN_HARI_RENTANG'] = formatHariRentangIndo(dataObj.izinTglMulai, dataObj.izinTglSelesai);
        tags['IZIN_HARI_MULAI'] = formatHariIndo(dataObj.izinTglMulai);
    }

    tags['SPMT_JABATAN_BARU'] = dataObj.spmtJabatanBaru || '';
    tags['PANGGILAN_MENGHADAP'] = dataObj.panggilanMenghadap || 'Wali Kelas / Guru BK / Kepala Sekolah';
    tags['PANGGILAN_KEPERLUAN'] = dataObj.panggilanKeperluan || '';
    if (dataObj.panggilanTgl) {
        if (!tags['HARI_ACARA'] && typeof formatHariIndo === 'function') tags['HARI_ACARA'] = formatHariIndo(dataObj.panggilanTgl);
        if (!tags['TANGGAL_ACARA'] && typeof formatTglIndo === 'function') tags['TANGGAL_ACARA'] = formatTglIndo(dataObj.panggilanTgl);
    }
    tags['REKOMENDASI_ISI'] = dataObj.rekomendasiIsi || '';
    tags['BA_JUDUL'] = dataObj.baJudul || '';
    const baRefDate = dataObj.baTanggal || dataObj.inpTglSaja || '';
    tags['BA_HARI'] = dataObj.baHari || (baRefDate && typeof formatHariIndo === 'function' ? formatHariIndo(baRefDate) : '') || '';
    tags['BA_TANGGAL_INDO'] = dataObj.baTanggalIndo || (baRefDate && typeof formatTglIndo === 'function' ? formatTglIndo(baRefDate) : '') || (tags['TANGGAL_SAJA'] || '');
    tags['BA_WAKTU'] = dataObj.baWaktu || '09.00 WIB s.d. Selesai';
    tags['BA_TEMPAT'] = dataObj.baTempat || sKop.nama_sekolah || '';
    const baModeResolved = dataObj.baMode || ((dataObj.baP2Nama && String(dataObj.baP2Nama).trim()) ? 'dua_pihak' : 'rapat');
    tags['baModeRapat'] = (baModeResolved === 'rapat');
    tags['baModeDuaPihak'] = (baModeResolved !== 'rapat');
    tags['BA_AGENDA'] = dataObj.baAgenda || dataObj.baJudul || '';
    tags['BA_PIMPINAN_RAPAT'] = dataObj.baPimpinanRapat || tags['TTD_NAMA'] || '';
    tags['BA_NOTULIS'] = dataObj.baNotulis || '';
    tags['BA_NOTULIS_NIP'] = dataObj.baNotulisNip || '';
    tags['BA_NOTULIS_NIP_LINE'] = (dataObj.baNotulisNip && String(dataObj.baNotulisNip).trim()) ? ('NIP. ' + String(dataObj.baNotulisNip).trim()) : '';
    tags['baAdaNotulis'] = Boolean(dataObj.baNotulis && String(dataObj.baNotulis).trim());
    tags['BA_PESERTA'] = dataObj.baPeserta || 'Dewan Guru dan Tenaga Kependidikan';
    tags['BA_P1_NAMA'] = dataObj.baP1Nama || tags['TTD_NAMA'] || '';
    tags['BA_P1_NIP'] = dataObj.baP1Nip || tags['TTD_NIP'] || '';
    tags['BA_P1_JABATAN'] = dataObj.baP1Jabatan || 'Kepala Sekolah';
    tags['BA_P2_NAMA'] = dataObj.baP2Nama || '';
    tags['BA_P2_NIP'] = dataObj.baP2Nip || '-';
    tags['BA_P2_JABATAN'] = dataObj.baP2Jabatan || '';
    tags['BA_URAIAN'] = dataObj.baUraian || '';
    tags['KUASA_PEMBERI_NAMA'] = dataObj.kuasaPemberiNama || tags['TTD_NAMA'] || '';
    tags['KUASA_PEMBERI_NIP'] = dataObj.kuasaPemberiNip || tags['TTD_NIP'] || '';
    tags['KUASA_PEMBERI_JABATAN'] = dataObj.kuasaPemberiJabatan || 'Kepala Sekolah';
    tags['KUASA_PEMBERI_UNIT_KERJA'] = dataObj.kuasaPemberiUnitKerja || sKop.nama_sekolah || '';
    tags['KUASA_PEMBERI_ALAMAT'] = dataObj.kuasaPemberiAlamat || sKop.alamat_sekolah || '';
    tags['KUASA_PENERIMA_NAMA'] = dataObj.kuasaPenerimaNama || '';
    tags['KUASA_PENERIMA_NIP'] = dataObj.kuasaPenerimaNip || '-';
    tags['KUASA_PENERIMA_JABATAN'] = dataObj.kuasaPenerimaJabatan || '';
    tags['KUASA_PENERIMA_UNIT_KERJA'] = dataObj.kuasaPenerimaUnitKerja || sKop.nama_sekolah || '';
    tags['KUASA_PENERIMA_ALAMAT'] = dataObj.kuasaPenerimaAlamat || sKop.alamat_sekolah || '';
    tags['KUASA_KEPERLUAN'] = dataObj.kuasaKeperluan || '';
    if (typeof formatTglIndo === 'function' && dataObj.spmtTglMulai) {
        tags['SPMT_TGL_MULAI'] = formatTglIndo(dataObj.spmtTglMulai);
        tags['SPMT_TGL_SELESAI'] = dataObj.spmtTglSelesai ? formatTglIndo(dataObj.spmtTglSelesai) : 'Sekarang / Seterusnya';
        tags['SPMT_TGL_RENTANG'] = formatRentangTglIndo(dataObj.spmtTglMulai, dataObj.spmtTglSelesai);
        tags['SPMT_HARI_RENTANG'] = formatHariRentangIndo(dataObj.spmtTglMulai, dataObj.spmtTglSelesai);
        tags['SPMT_HARI_MULAI'] = formatHariIndo(dataObj.spmtTglMulai);
    }

    tags['TUJUAN_NIP'] = dataObj.tujuanNip || '';
    tags['TUJUAN_PANGKAT'] = dataObj.tujuanPangkat || '';
    tags['TUJUAN_BIDANG'] = dataObj.tujuanBidang || dataObj.tujuanJabatan || '';
    tags['TUJUAN_ALAMAT'] = dataObj.tujuanAlamat || '';
    tags['DASAR_HUKUM'] = dataObj.dasarHukum || '';
    tags['NAMA_SEKOLAH'] = tags['NAMA_SEKOLAH'] || (sKop.nama_sekolah || '').toUpperCase();

    tags['isSendirian'] = true;
    tags['isKolektif'] = false;
    tags['isLampiran'] = false;
    tags['tabelKolektif'] = '';

    let xmlKolektif = '';

    function buildXmlTabelKolektif(headers, rows, widths) {
        let xml = '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:jc w:val="center"/><w:tblBorders>';
        xml += '<w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        xml += '<w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        xml += '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        xml += '<w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        xml += '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        xml += '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        xml += '</w:tblBorders></w:tblPr><w:tblGrid>';
        for (let i = 0; i < headers.length; i++) xml += '<w:gridCol/>';
        xml += '</w:tblGrid>';

        const escapeXmlText = (str) => String(str === undefined || str === null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');

        const parseCell = (val) => {
            let parts = String(val === undefined || val === null ? '' : val).split('<br/>');
            return parts.map(p => `<w:t xml:space="preserve">${escapeXmlText(p)}</w:t>`).join('<w:br/>');
        };

        xml += '<w:tr><w:trPr><w:trHeight w:val="400"/><w:jc w:val="center"/></w:trPr>';
        headers.forEach((h, i) => {
            let w = widths && widths[i] ? widths[i] : 1000;
            xml += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="pct"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr>${parseCell(h)}</w:r></w:p></w:tc>`;
        });
        xml += '</w:tr>';

        rows.forEach((row, idx) => {
            xml += '<w:tr><w:trPr><w:trHeight w:val="400"/></w:trPr>';
            row.forEach((cell, cidx) => {
                let jc = cidx === 0 ? 'center' : 'left';
                let w = widths && widths[cidx] ? widths[cidx] : 1000;
                xml += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="pct"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="${jc}"/></w:pPr><w:r>${parseCell(cell)}</w:r></w:p></w:tc>`;
            });
            xml += '</w:tr>';
        });
        xml += '</w:tbl>';
        return xml;
    }

    function readKolektifFromTable(tableId, colNames, fallbackJson) {
        let result = {};
        colNames.forEach(col => result[col] = []);
        if (typeof $ !== "undefined") {
            $(`#${tableId} tbody tr`).each(function () {
                let cells = $(this).find('input, select');
                if (cells.length) {
                    colNames.forEach((col, i) => {
                        result[col].push($(cells[i]).val() || '');
                    });
                }
            });
        }
        const domHasData = colNames.some(col => (result[col] || []).some(v => String(v || '').trim() !== ''));
        if (!domHasData && fallbackJson) {
            try {
                const parsed = typeof fallbackJson === 'string' ? JSON.parse(fallbackJson) : fallbackJson;
                if (Array.isArray(parsed) && parsed.length > 0) {
                    colNames.forEach(col => result[col] = []);
                    parsed.forEach(rowObj => {
                        colNames.forEach(col => result[col].push((rowObj && rowObj[col]) || ''));
                    });
                }
            } catch (_) { }
        }
        return result;
    }

    if (templateName === '6. Surat Tugas (ST).docx') {
        let modeSpt = dataObj.modeSpt || 'sendirian';
        tags['isSendirian'] = modeSpt === 'sendirian';
        tags['isKolektif'] = modeSpt === 'kolektif';
        tags['isLampiran'] = modeSpt === 'lampiran';
        if (modeSpt === 'kolektif') {
            tags['tabelKolektif'] = '{TABEL_KOLEKTIF}';
            const kData = readKolektifFromTable('tblSptKolektif', ['nama', 'nip', 'pangkat', 'jabatan', 'ket'], dataObj.kolektifSptRows);
            let headers = ['No', 'Nama Pegawai<br/>NIP', 'Pangkat / Gol', 'Jabatan', 'Keterangan'];
            let widths = [300, 1800, 1000, 1100, 800];
            let rows = [];
            for (let i = 0; i < (kData.nama ? kData.nama.length : 0); i++) {
                rows.push([i + 1, (kData.nama[i] || '-') + '<br/>' + (kData.nip[i] || '-'), kData.pangkat[i] || '-', kData.jabatan[i] || '-', kData.ket[i] || '-']);
            }
            if (rows.length > 0) xmlKolektif = buildXmlTabelKolektif(headers, rows, widths);
        }
    } else if (templateName === '4. Surat Keterangan.docx') {
        let modeSuket = dataObj.modeSuket || 'sendirian';
        tags['isSendirian'] = modeSuket === 'sendirian';
        tags['isKolektif'] = modeSuket === 'kolektif';
        tags['isLampiran'] = modeSuket === 'lampiran';
        tags['isStandar'] = modeSuket === 'standar';
        if (modeSuket === 'kolektif') {
            tags['tabelKolektif'] = '{TABEL_KOLEKTIF}';
            const kData = readKolektifFromTable('tblSuketKolektif', ['nama', 'nip', 'pangkat', 'jabatan', 'ket'], dataObj.kolektifSuketRows);
            let headers = ['No', 'Nama Pegawai<br/>NIP', 'Pangkat / Gol', 'Jabatan', 'Keterangan'];
            let widths = [300, 1800, 1000, 1100, 800];
            let rows = [];
            for (let i = 0; i < (kData.nama ? kData.nama.length : 0); i++) {
                rows.push([i + 1, (kData.nama[i] || '-') + '<br/>' + (kData.nip[i] || '-'), kData.pangkat[i] || '-', kData.jabatan[i] || '-', kData.ket[i] || '-']);
            }
            if (rows.length > 0) xmlKolektif = buildXmlTabelKolektif(headers, rows, widths);
        } else {
            tags['tabelKolektif'] = '{TABEL_KOLEKTIF}';
        }
    } else if (templateName === '7. Surat Keterangan Siswa.docx') {
        let modeSis = dataObj.modeSis || 'sendirian';
        tags['isSendirian'] = modeSis === 'sendirian';
        tags['isKolektif'] = modeSis === 'kolektif';
        tags['isLampiran'] = modeSis === 'lampiran';
        if (modeSis === 'kolektif') {
            tags['tabelKolektif'] = '{TABEL_KOLEKTIF}';
            const kData = readKolektifFromTable('tblSisKolektif', ['nama', 'nis', 'ttl', 'jk', 'kelas', 'ortu', 'ket'], dataObj.kolektifSisRows);
            let headers = ['No', 'Nama Siswa<br/>NIS/NISN', 'Tempat, Tanggal Lahir', 'JK', 'Kelas', 'Nama Ortu', 'Keterangan'];
            let widths = [250, 1250, 1000, 400, 500, 800, 800];
            let rows = [];
            for (let i = 0; i < (kData.nama ? kData.nama.length : 0); i++) {
                rows.push([i + 1, (kData.nama[i] || '-') + '<br/>' + (kData.nis[i] || '-'), kData.ttl[i] || '-', kData.jk[i] || '-', kData.kelas[i] || '-', kData.ortu[i] || '-', kData.ket[i] || '-']);
            }
            if (rows.length > 0) xmlKolektif = buildXmlTabelKolektif(headers, rows, widths);
        } else {
            tags['tabelKolektif'] = '{TABEL_KOLEKTIF}';
        }
    }

    doc.render(tags);

    let finalXmlDoc = doc.getZip().file('word/document.xml').asText();

    function replaceParagraph(xmlStr, marker, replacement) {
        let idx = xmlStr.indexOf(marker);
        while (idx !== -1) {
            let before = xmlStr.substring(0, idx);
            let after = xmlStr.substring(idx + marker.length);
            let startTag = Math.max(before.lastIndexOf('<w:p '), before.lastIndexOf('<w:p>'));
            let endTag = after.indexOf('</w:p>');
            if (startTag !== -1 && endTag !== -1) {
                xmlStr = xmlStr.substring(0, startTag) + replacement + after.substring(endTag + 6);
                idx = xmlStr.indexOf(marker, startTag + replacement.length);
            } else {
                xmlStr = before + replacement + after;
                idx = xmlStr.indexOf(marker, before.length + replacement.length);
            }
        }
        return xmlStr;
    }

    if (xmlKolektif) {
        finalXmlDoc = replaceParagraph(finalXmlDoc, '{TABEL_KOLEKTIF}', xmlKolektif);
    } else {
        finalXmlDoc = replaceParagraph(finalXmlDoc, '{TABEL_KOLEKTIF}', '');
    }
    if (finalXmlDoc.includes('###KOP_HALAMAN_2###')) {
        finalXmlDoc = replaceParagraph(finalXmlDoc, '###KOP_HALAMAN_2###', '');
    }

    const escapeXmlText = (str) => String(str === undefined || str === null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const buildLampiranTableXml = (tabelData, isLandscape = false) => {
        if (!Array.isArray(tabelData) || tabelData.length === 0) return '';
        const numCols = tabelData[0].length;
        if (!numCols) return '';

        let tblXml = '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:jc w:val="center"/><w:tblBorders>';
        tblXml += '<w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        tblXml += '<w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        tblXml += '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        tblXml += '<w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        tblXml += '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        tblXml += '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
        tblXml += '</w:tblBorders></w:tblPr>';

        const totalDxa = isLandscape ? 14800 : 9200;
        const noColDxa = (numCols > 1) ? 650 : totalDxa;
        const otherColDxa = (numCols > 1) ? Math.floor((totalDxa - noColDxa) / (numCols - 1)) : totalDxa;
        const noColPct = (numCols > 1) ? (isLandscape ? 250 : 350) : 5000;
        const otherColPct = (numCols > 1) ? Math.floor((5000 - noColPct) / (numCols - 1)) : 5000;

        tblXml += '<w:tblGrid>';
        for (let c = 0; c < numCols; c++) {
            const colDxa = (c === 0 && numCols > 1) ? noColDxa : otherColDxa;
            tblXml += `<w:gridCol w:w="${colDxa}"/>`;
        }
        tblXml += '</w:tblGrid>';

        tabelData.forEach((row, ri) => {
            const isHeader = (ri === 0);
            tblXml += '<w:tr><w:trPr><w:cantSplit/></w:trPr>';
            row.forEach((cell, ci) => {
                const isNoCol = (ci === 0 && numCols > 1);
                const cellPct = isNoCol ? noColPct : otherColPct;
                const align = (isHeader || isNoCol) ? 'center' : 'left';
                const shade = isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="D0E4FF"/>' : '';
                const bold = isHeader ? '<w:b/>' : '';

                const safe = (cell || '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const lines = safe.split(/\r?\n|<br\s*\/?>/i);
                const textNodes = lines.map(l => `<w:t xml:space="preserve">${l}</w:t>`).join('<w:br/>');

                tblXml += `<w:tc>`;
                tblXml += `<w:tcPr><w:tcW w:w="${cellPct}" w:type="pct"/>${shade}<w:vAlign w:val="center"/></w:tcPr>`;
                tblXml += `<w:p><w:pPr><w:jc w:val="${align}"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>`;
                tblXml += `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>${bold}<w:sz w:val="20"/></w:rPr>${textNodes}</w:r>`;
                tblXml += `</w:p></w:tc>`;
            });
            tblXml += '</w:tr>';
        });
        tblXml += '</w:tbl>';
        return tblXml;
    };

    const isStandaloneLampiran = Boolean(templateName && /lampiran/i.test(templateName));

    if (dataObj.dataTabelLampiran) {
        try {
            const tabelData = JSON.parse(dataObj.dataTabelLampiran);
            const tblXml = buildLampiranTableXml(tabelData, dataObj.orientasiHalaman === 'landscape');
            if (tblXml) {
                finalXmlDoc = replaceParagraph(finalXmlDoc, '###TABEL_LAMPIRAN###', tblXml);
            } else {
                finalXmlDoc = finalXmlDoc.replace(/###TABEL_LAMPIRAN###/g, '');
            }
        } catch (e) {
            console.warn('[Generator] Error parsing dataTabelLampiran:', e);
            finalXmlDoc = finalXmlDoc.replace(/###TABEL_LAMPIRAN###/g, '');
        }
    } else {
        finalXmlDoc = finalXmlDoc.replace(/###TABEL_LAMPIRAN###/g, '');
    }

    if (dataObj.pengantarIsi) {
        try {
            let tblXml = '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>';
            tblXml += '<w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
            tblXml += '<w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
            tblXml += '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
            tblXml += '<w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
            tblXml += '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
            tblXml += '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
            tblXml += '</w:tblBorders></w:tblPr>';
            tblXml += '<w:tblGrid><w:gridCol w:w="1000"/><w:gridCol w:w="4000"/><w:gridCol w:w="2000"/><w:gridCol w:w="3000"/></w:tblGrid>';
            tblXml += '<w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="D0E4FF"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="22"/></w:rPr><w:t>No</w:t></w:r></w:p></w:tc><w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="D0E4FF"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="22"/></w:rPr><w:t>Jenis yang dikirim</w:t></w:r></w:p></w:tc><w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="D0E4FF"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="22"/></w:rPr><w:t>Banyaknya</w:t></w:r></w:p></w:tc><w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="D0E4FF"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="22"/></w:rPr><w:t>Keterangan</w:t></w:r></w:p></w:tc></w:tr>';
            const safeIsi = (dataObj.pengantarIsi || '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const safeJml = (dataObj.pengantarJml || '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const safeKet = (dataObj.pengantarKet || '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            tblXml += `<w:tr><w:tc><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${safeIsi}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${safeJml}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${safeKet}</w:t></w:r></w:p></w:tc></w:tr>`;
            tblXml += '</w:tbl>';
            finalXmlDoc = replaceParagraph(finalXmlDoc, '###TABEL_PENGANTAR###', tblXml);
        } catch (e) { }
    } else {
        finalXmlDoc = finalXmlDoc.replace(/###TABEL_PENGANTAR###/g, '');
    }

    const isTteActive = Boolean(dataObj && (dataObj.isTte === true || dataObj.isTte === 'true' || dataObj.isTte === 'ya'));
    let tteQrDrawXml = '';
    if (isTteActive) {
        let qrPng = dataObj.tteQrPng || '';
        if (!qrPng && dataObj.tteVerifyUrl && typeof SiDiMAS_QR !== 'undefined' && SiDiMAS_QR.generatePngDataUrl) {
            try { qrPng = SiDiMAS_QR.generatePngDataUrl(dataObj.tteVerifyUrl, 240, 2); } catch (_) { }
        }
        if (qrPng) {
            tteQrDrawXml = injectTteQrPngToZip(doc.getZip(), qrPng, 648000);
        }
    }

    const safeTglTtd = escapeXmlText(dataObj.tanggalSuratFull || '');
    const safeNamaTtd = escapeXmlText(isAn ? (dataObj.anNama || '') : (dataObj.ttdNama || sKop.kepsek_nama || ''));
    const safePangkatTtd = escapeXmlText(isAn ? (dataObj.anPangkat || '') : (dataObj.ttdPangkat || sKop.kepsek_pangkat || ''));
    const safeNipTtd = escapeXmlText(isAn ? (dataObj.anNip || '') : (dataObj.ttdNip || sKop.kepsek_nip || ''));
    const safeJabatanAnTtd = escapeXmlText(dataObj.anJabatan || '');

    const buildTtdXml = (withTanggal, isLandscape = false) => {
        const leftPct = isLandscape ? 3100 : 2750;
        const rightPct = isLandscape ? 1900 : 2250;
        const leftDxa = isLandscape ? 9200 : 5500;
        const rightDxa = isLandscape ? 5600 : 4500;
        let ttdXml = '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:jc w:val="center"/><w:tblBorders><w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>';
        ttdXml += `<w:tblGrid><w:gridCol w:w="${leftDxa}"/><w:gridCol w:w="${rightDxa}"/></w:tblGrid>`;
        ttdXml += `<w:tr><w:tc><w:tcPr><w:tcW w:w="${leftPct}" w:type="pct"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p></w:tc><w:tc><w:tcPr><w:tcW w:w="${rightPct}" w:type="pct"/></w:tcPr>`;

        if (withTanggal) {
            ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${safeTglTtd}</w:t></w:r></w:p>`;
        }

        if (isAn) {
            ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">a.n. Kepala Sekolah,</w:t></w:r></w:p>`;
            ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${safeJabatanAnTtd}</w:t></w:r></w:p>`;
        } else {
            ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">Kepala Sekolah,</w:t></w:r></w:p>`;
        }

        if (isTteActive && tteQrDrawXml) {
            ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/><w:ind w:left="280"/></w:pPr><w:r>${tteQrDrawXml}</w:r></w:p>`;
        } else {
            ttdXml += `<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>`;
        }
        ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${safeNamaTtd}</w:t></w:r></w:p>`;
        ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${safePangkatTtd}</w:t></w:r></w:p>`;
        ttdXml += `<w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">NIP. ${safeNipTtd}</w:t></w:r></w:p>`;

        ttdXml += '</w:tc></w:tr></w:tbl>';
        return ttdXml;
    };

    if (finalXmlDoc.includes('###TTD_DINAMIS###') || finalXmlDoc.includes('###TTD_DINAMIS_TANGGAL###')) {
        try {
            if (finalXmlDoc.includes('###TTD_DINAMIS###')) {
                finalXmlDoc = replaceParagraph(finalXmlDoc, '###TTD_DINAMIS###', buildTtdXml(false, false));
            }
            if (finalXmlDoc.includes('###TTD_DINAMIS_TANGGAL###')) {
                finalXmlDoc = replaceParagraph(finalXmlDoc, '###TTD_DINAMIS_TANGGAL###', buildTtdXml(true, false));
            }
        } catch (e) { }
    }

    if (dataObj.orientasiHalaman && isStandaloneLampiran) {
        try {
            const targetOrient = dataObj.orientasiHalaman;
            finalXmlDoc = finalXmlDoc.replace(/<w:pgSz\b[^>]*>/g, function (match) {
                let w = match.match(/w:w="([0-9]+)"/);
                let h = match.match(/w:h="([0-9]+)"/);
                let currOrient = match.match(/w:orient="([^"]+)"/);
                currOrient = currOrient ? currOrient[1] : 'portrait';

                if (w && h && currOrient !== targetOrient) {
                    return `<w:pgSz w:w="${h[1]}" w:h="${w[1]}" w:orient="${targetOrient}"/>`;
                } else if (currOrient !== targetOrient && (!w || !h)) {
                    return match.replace(/>$/, ` w:orient="${targetOrient}"/>`);
                }
                return match;
            });
        } catch (errOrient) { console.warn('Gagal mengubah orientasi halaman:', errOrient); }
    }

    // Penggabungan halaman Lampiran (Template 99) sebagai Section 2 dengan orientasi independen (Portrait / Landscape)
    const isLampiranGabungActive = !isStandaloneLampiran && (dataObj.useLampiranGabung === 'ya' || dataObj.useLampiranGabung === 'on');
    if (isLampiranGabungActive) {
        try {
            const sectIdx = finalXmlDoc.lastIndexOf('<w:sectPr');
            const bodyEndIdx = finalXmlDoc.lastIndexOf('</w:body>');
            if (sectIdx !== -1 && bodyEndIdx !== -1 && sectIdx < bodyEndIdx) {
                const sect1Pr = finalXmlDoc.slice(sectIdx, bodyEndIdx);
                const pgSzMatch = sect1Pr.match(/<w:pgSz[^>]*w:w="(\d+)"[^>]*w:h="(\d+)"/) || sect1Pr.match(/<w:pgSz[^>]*w:h="(\d+)"[^>]*w:w="(\d+)"/);
                let dimA = 11909, dimB = 16834;
                if (pgSzMatch) {
                    dimA = parseInt(pgSzMatch[1], 10) || 11909;
                    dimB = parseInt(pgSzMatch[2], 10) || 16834;
                }
                const baseShort = Math.min(dimA, dimB);
                const baseLong = Math.max(dimA, dimB);

                const targetLampOrient = (dataObj.lampiranOrientasi === 'portrait') ? 'portrait' : 'landscape';
                const isLampLandscape = (targetLampOrient === 'landscape');
                const pgSz2 = isLampLandscape
                    ? `<w:pgSz w:w="${baseLong}" w:h="${baseShort}" w:orient="landscape"/>`
                    : `<w:pgSz w:w="${baseShort}" w:h="${baseLong}"/>`;

                const headerTitle = String(dataObj.lampiranHeaderTitle || 'LAMPIRAN SURAT KEPALA SEKOLAH').trim();
                const nomorSurat = String(tags['NOMOR_SURAT'] || '').trim();
                const tanggalSurat = String(tags['TANGGAL_SAJA'] || tags['TANGGAL_SURAT'] || '').trim();
                const rawFallbackTentang = String(dataObj.perihal || dataObj.isiUmum || dataObj.suketIsi || dataObj.siswaKet || '')
                    .replace(/\s+/g, ' ').trim();
                const tentangSurat = String(
                    dataObj.lampiranTentang ||
                    dataObj.perihal ||
                    (rawFallbackTentang.length > 160 ? rawFallbackTentang.slice(0, 157) + '...' : rawFallbackTentang) ||
                    (templateName ? templateName.replace(/^\d+\.\s*/, '').replace(/\.docx$/i, '') : '')
                ).trim();
                const judulTabel = String(dataObj.lampiranJudulTabel || '').trim();

                let lampXml = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr>${sect1Pr}</w:pPr></w:p>`;
                lampXml += `<w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXmlText(headerTitle)}</w:t></w:r></w:p>`;

                const metaRows = [
                    ['Nomor', nomorSurat || '-'],
                    ['Tanggal', tanggalSurat || '-'],
                    ['Tentang', tentangSurat || '-']
                ];
                const metaWidth3 = isLampLandscape ? 13100 : 7500;
                lampXml += `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="1400"/><w:gridCol w:w="300"/><w:gridCol w:w="${metaWidth3}"/></w:tblGrid>`;
                metaRows.forEach(([lbl, val]) => {
                    lampXml += '<w:tr>';
                    lampXml += `<w:tc><w:tcPr><w:tcW w:w="700" w:type="pct"/><w:vAlign w:val="top"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXmlText(lbl)}</w:t></w:r></w:p></w:tc>`;
                    lampXml += `<w:tc><w:tcPr><w:tcW w:w="150" w:type="pct"/><w:vAlign w:val="top"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t>:</w:t></w:r></w:p></w:tc>`;
                    lampXml += `<w:tc><w:tcPr><w:tcW w:w="4150" w:type="pct"/><w:vAlign w:val="top"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXmlText(val)}</w:t></w:r></w:p></w:tc>`;
                    lampXml += '</w:tr>';
                });
                lampXml += '</w:tbl>';

                if (judulTabel) {
                    lampXml += `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="160" w:after="100"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXmlText(judulTabel)}</w:t></w:r></w:p>`;
                } else {
                    lampXml += `<w:p><w:pPr><w:spacing w:before="80" w:after="80"/></w:pPr></w:p>`;
                }

                let tblGabungXml = '';
                if (dataObj.dataTabelLampiranGabung) {
                    try {
                        const tabelGabungData = JSON.parse(dataObj.dataTabelLampiranGabung);
                        tblGabungXml = buildLampiranTableXml(tabelGabungData, isLampLandscape);
                    } catch (eTblG) {
                        console.warn('[Generator] Error parsing dataTabelLampiranGabung:', eTblG);
                    }
                }
                if (tblGabungXml) lampXml += tblGabungXml;

                lampXml += `<w:p><w:pPr><w:spacing w:before="240" w:after="0"/></w:pPr></w:p>`;
                lampXml += buildTtdXml(false, isLampLandscape);

                const sect2Pr = `<w:sectPr><w:type w:val="nextPage"/>${pgSz2}<w:pgMar w:top="680" w:right="680" w:bottom="566" w:left="680" w:header="720" w:footer="720" w:gutter="0"/><w:cols w:space="720"/></w:sectPr>`;
                finalXmlDoc = finalXmlDoc.slice(0, sectIdx) + lampXml + sect2Pr + finalXmlDoc.slice(bodyEndIdx);
            }
        } catch (errGabung) {
            console.warn('[Generator] Gagal menggabungkan halaman lampiran:', errGabung);
        }
    }

    finalXmlDoc = applyTteMarkerInXml(finalXmlDoc, isTteActive, tteQrDrawXml);

    doc.getZip().file('word/document.xml', finalXmlDoc);
    return doc;
}

/* --- HELPER TTE ELEKTRONIK & QR CODE ({TTE_QR}) --- */
function injectTteQrPngToZip(zip, pngDataUrl, emuSize = 648000) {
    if (!zip || !pngDataUrl) return '';
    const clean = String(pngDataUrl).replace(/^data:image\/(png|jpg|jpeg|gif|webp);base64,/i, '');
    const bs = (typeof atob === 'function') ? atob(clean) : Buffer.from(clean, 'base64').toString('binary');
    const bytes = new Uint8Array(bs.length);
    for (let i = 0; i < bs.length; i++) bytes[i] = bs.charCodeAt(i);
    zip.file('word/media/tte_qr.png', bytes);

    const rId = 'rIdTteQr';
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
        let relsStr = relsFile.asText();
        if (!relsStr.includes(`Id="${rId}"`)) {
            relsStr = relsStr.replace(
                '</Relationships>',
                `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/tte_qr.png"/></Relationships>`
            );
            zip.file('word/_rels/document.xml.rels', relsStr);
        }
    }

    const ctFile = zip.file('[Content_Types].xml');
    if (ctFile) {
        let ctStr = ctFile.asText();
        if (!/Extension="png"/i.test(ctStr)) {
            ctStr = ctStr.replace(
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/>'
            );
            zip.file('[Content_Types].xml', ctStr);
        }
    }

    const picId = 951;
    return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${emuSize}" cy="${emuSize}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${picId}" name="TteQrImg"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${picId}" name="TteQrImg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emuSize}" cy="${emuSize}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
}

function isBlankWordParagraphXml(pXml) {
    if (!pXml || /<w:(drawing|pict|sectPr|object|tbl)\b/i.test(pXml)) return false;
    return pXml.replace(/<[^>]+>/g, '').trim() === '';
}

function findPrevWordParagraphBounds(xmlBefore) {
    const trimmed = xmlBefore;
    if (trimmed.endsWith('</w:p>')) {
        const idxOpen = Math.max(trimmed.lastIndexOf('<w:p '), trimmed.lastIndexOf('<w:p>'));
        if (idxOpen === -1) return null;
        const segment = trimmed.slice(idxOpen);
        if (/<(\/?w:tc|\/?w:tbl|w:body)\b/.test(segment)) return null;
        return { start: idxOpen, xml: segment };
    }
    const selfMatch = trimmed.match(/<w:p(?:\s+[^>]*?)?\/>$/);
    if (selfMatch) {
        return { start: trimmed.length - selfMatch[0].length, xml: selfMatch[0] };
    }
    return null;
}

function findNextWordParagraphBounds(xmlAfter) {
    if (!xmlAfter.startsWith('<w:p')) return null;
    if (!/^<w:p(?:\s|>|\/)/.test(xmlAfter)) return null;
    const selfEnd = xmlAfter.match(/^<w:p(?:\s+[^>]*?)?\/>/);
    if (selfEnd) return { end: selfEnd[0].length, xml: selfEnd[0] };
    const closeIdx = xmlAfter.indexOf('</w:p>');
    if (closeIdx === -1) return null;
    const segment = xmlAfter.slice(0, closeIdx + 6);
    if (/<(\/?w:tc|\/?w:tbl|w:body)\b/.test(segment)) return null;
    return { end: closeIdx + 6, xml: segment };
}

function applyTteMarkerInXml(xmlStr, isTte, qrDrawXml) {
    let out = String(xmlStr || '');
    const markers = ['###TTE_QR###', '{TTE_QR}', '{QR_TTE}'];
    if (!isTte || !qrDrawXml) {
        markers.forEach(m => { out = out.split(m).join(''); });
        return out;
    }

    for (const marker of markers) {
        let searchFrom = 0;
        let idx = out.indexOf(marker, searchFrom);
        while (idx !== -1) {
            let before = out.substring(0, idx);
            const pStart = Math.max(before.lastIndexOf('<w:p '), before.lastIndexOf('<w:p>'));
            const pEndRel = out.indexOf('</w:p>', idx + marker.length);
            if (pStart === -1 || pEndRel === -1) {
                out = out.slice(0, idx) + out.slice(idx + marker.length);
                idx = out.indexOf(marker, idx);
                continue;
            }
            const pEnd = pEndRel + 6;
            let curBefore = out.slice(0, pStart);
            let pXml = out.slice(pStart, pEnd);
            let curAfter = out.slice(pEnd);

            // Hapus paragraf kosong berdekatan sebelum & sesudah QR agar QR tepat di tengah tanpa spasi enter berlebih
            for (let step = 0; step < 6; step++) {
                const prev = findPrevWordParagraphBounds(curBefore);
                if (prev && isBlankWordParagraphXml(prev.xml)) {
                    curBefore = curBefore.slice(0, prev.start);
                } else {
                    break;
                }
            }
            for (let step = 0; step < 6; step++) {
                const next = findNextWordParagraphBounds(curAfter);
                if (next && isBlankWordParagraphXml(next.xml)) {
                    curAfter = curAfter.slice(next.end);
                } else {
                    break;
                }
            }

            // Pertahankan indentasi/perataan paragraf asli, rapikan spasi baris & ganti run marker dengan gambar QR
            if (/<w:pPr\b/.test(pXml)) {
                pXml = pXml.replace(/<w:spacing\b[^>]*\/>/g, '');
                pXml = pXml.replace('<w:pPr>', '<w:pPr><w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/>');
            } else {
                pXml = pXml.replace(/^<w:p\b([^>]*)>/, '<w:p$1><w:pPr><w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/></w:pPr>');
            }

            const runRegex = new RegExp(`<w:r\\b[^>]*>(?:(?!<\\/w:r>).)*?${marker.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}.*?<\\/w:r>`);
            if (runRegex.test(pXml)) {
                pXml = pXml.replace(runRegex, `<w:r>${qrDrawXml}</w:r>`);
            } else {
                pXml = pXml.replace(marker, '') + '';
                const closeP = pXml.lastIndexOf('</w:p>');
                if (closeP !== -1) pXml = pXml.slice(0, closeP) + `<w:r>${qrDrawXml}</w:r></w:p>`;
            }

            out = curBefore + pXml + curAfter;
            searchFrom = curBefore.length + pXml.length;
            idx = out.indexOf(marker, searchFrom);
        }
    }
    return out;
}

function stampQrIntoRenderedTtdXml(xmlStr, qrDrawXml, fallbackSignerName) {
    let out = String(xmlStr || '');
    if (!qrDrawXml) return out;
    if (out.includes('###TTE_QR###') || out.includes('{TTE_QR}') || out.includes('{QR_TTE}')) {
        return applyTteMarkerInXml(out, true, qrDrawXml);
    }

    // Fallback untuk DOCX yang sudah pernah dirender: cari paragraf jabatan TTD terakhir (termasuk run terpecah oleh <w:proofErr>)
    const paraRegex = /<w:p\b[^>]*>(?:(?!<\/w:p>).)*<\/w:p>/g;
    const jabatanTextRe = /^(?:(?:a\.n\.?\s*)?(?:Pihak\s+Pertama\s*\/\s*)?Kepala\s+Sekolah(?:\s*\/\s*Pimpinan\s+Rapat)?|Pihak\s+Pertama|Pemberi\s+Kuasa)[,:]?$/i;
    let lastMatch = null;
    let m;
    while ((m = paraRegex.exec(out)) !== null) {
        const plain = m[0].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        if (jabatanTextRe.test(plain) || /Kepala\s+Sekolah,\s*$/i.test(plain)) {
            lastMatch = { index: m.index, length: m[0].length, xml: m[0] };
        }
    }
    if (!lastMatch) return out;

    const afterJabIdx = lastMatch.index + lastMatch.length;
    let rest = out.slice(afterJabIdx);
    let consumedEmpty = 0;
    const hadIndMatch = lastMatch.xml.match(/<w:ind\b[^>]*\/>/);
    const indXml = hadIndMatch ? hadIndMatch[0] : '';
    const hadJcMatch = lastMatch.xml.match(/<w:jc\b[^>]*\/>/);
    const jcXml = hadJcMatch ? hadJcMatch[0] : '<w:jc w:val="left"/>';

    for (let step = 0; step < 8; step++) {
        const next = findNextWordParagraphBounds(rest);
        if (next && isBlankWordParagraphXml(next.xml)) {
            rest = rest.slice(next.end);
            consumedEmpty++;
        } else {
            break;
        }
    }
    if (consumedEmpty > 0 || (fallbackSignerName && rest.slice(0, 600).includes(fallbackSignerName))) {
        const qrPara = `<w:p><w:pPr>${jcXml}<w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/>${indXml}</w:pPr><w:r>${qrDrawXml}</w:r></w:p>`;
        return out.slice(0, afterJabIdx) + qrPara + rest;
    }
    return out;
}

window.stampTteIntoExistingDocxBuffer = function (arrayBuffer, tteMeta, sKop) {
    const zip = new PizZip(arrayBuffer);
    let qrPng = (tteMeta && tteMeta.tteQrPng) || '';
    if (!qrPng && tteMeta && tteMeta.tteVerifyUrl && typeof SiDiMAS_QR !== 'undefined') {
        qrPng = SiDiMAS_QR.generatePngDataUrl(tteMeta.tteVerifyUrl, 240, 2);
    }
    const qrDrawXml = injectTteQrPngToZip(zip, qrPng, 648000);
    const docFile = zip.file('word/document.xml');
    if (docFile && qrDrawXml) {
        let xml = docFile.asText();
        xml = stampQrIntoRenderedTtdXml(xml, qrDrawXml, (sKop && sKop.kepsek_nama) || '');
        zip.file('word/document.xml', xml);
    }
    return zip;
};
/* --- GENERATOR SURAT --- */
function toggleModeAreas(radioName, prefix) {
    const selectedMode = $(`input[name="${radioName}"]:checked`).val() || 'sendirian';
    ['standar', 'sendirian', 'kolektif', 'lampiran'].forEach(mode => {
        const area = $(`#${prefix}Area${mode.charAt(0).toUpperCase()}${mode.slice(1)}`);
        if (area.length) {
            const isVisible = mode === selectedMode;
            area.toggleClass('hide', !isVisible)
                .find('input, textarea, select, button').prop('disabled', !isVisible);
        }
    });
}

function toggleModeSpt() {
    toggleModeAreas('modeSpt', 'spt');
    if (!$('#box-spt').hasClass('d-none')) {
        syncLampiranGabungUI('#box-spt', $('input[name="modeSpt"]:checked').val() || 'sendirian');
    }
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}
function toggleModeSuket() {
    toggleModeAreas('modeSuket', 'suket');
    const selectedMode = $(`input[name="modeSuket"]:checked`).val() || 'sendirian';
    const txtArea = $('#txtSuketIsi');
    const badge = $('#badgeSuketMode');
    if (selectedMode === 'standar') {
        txtArea.attr('rows', 7);
        if (badge.length) badge.removeClass('bg-secondary bg-warning bg-success').addClass('bg-primary').text('Mode: Standar (Umum)');
    } else if (selectedMode === 'kolektif') {
        txtArea.attr('rows', 4);
        if (badge.length) badge.removeClass('bg-primary bg-warning bg-secondary').addClass('bg-success').text('Mode: Kolektif');
    } else if (selectedMode === 'lampiran') {
        txtArea.attr('rows', 4);
        if (badge.length) badge.removeClass('bg-primary bg-secondary bg-success').addClass('bg-warning text-dark').text('Mode: Lampiran');
    } else {
        txtArea.attr('rows', 4);
        if (badge.length) badge.removeClass('bg-primary bg-warning bg-success text-dark').addClass('bg-secondary').text('Mode: 1 Pegawai');
    }
    if (!$('#box-suket').hasClass('d-none')) {
        syncLampiranGabungUI('#box-suket', selectedMode);
    }
    if (typeof updateLiveSuratPreview === 'function') {
        updateLiveSuratPreview();
    }
}
function toggleModeSis() {
    toggleModeAreas('modeSis', 'sis');
    if (!$('#box-sis').hasClass('d-none')) {
        syncLampiranGabungUI('#box-sis', $('input[name="modeSis"]:checked').val() || 'sendirian');
    }
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

const TEMPLATES_SWITCH_LAMPIRAN = ['#box-umum', '#box-sk', '#box-berita-acara', '#box-rekomendasi-siswa'];
const TEMPLATES_RADIO_LAMPIRAN = ['#box-spt', '#box-suket', '#box-sis'];

function updateLampiranOrientBadge() {
    const orient = $('#inLampiranOrientasi').val() || 'landscape';
    const label = orient === 'landscape'
        ? 'Surat Utama: Tegak | Lampiran: Miring (Landscape)'
        : 'Surat Utama: Tegak | Lampiran: Tegak (Portrait)';
    $('#badgeOrientLampiranGabung').text(label);
}

function toggleLampiranGabung(triggerPreview = true) {
    const wrapVisible = !$('#wrapLampiranGabung').hasClass('d-none');
    const isChecked = wrapVisible && $('#chkLampiranGabung').is(':checked');
    $('#panelLampiranGabung')
        .toggleClass('d-none', !isChecked)
        .find('input, select, textarea, button')
        .prop('disabled', !isChecked);
    updateLampiranOrientBadge();
    if (triggerPreview && typeof updateLiveSuratPreview === 'function') {
        updateLiveSuratPreview();
    }
}

function syncLampiranGabungUI(aid, forcedRadioMode) {
    const $wrap = $('#wrapLampiranGabung');
    if (!$wrap.length) return;

    const isSwitch = TEMPLATES_SWITCH_LAMPIRAN.includes(aid);
    const isRadio = TEMPLATES_RADIO_LAMPIRAN.includes(aid);

    const headerEl = document.getElementById('inLampiranHeaderTitle');
    if (headerEl && !headerEl.dataset.manual) {
        if (aid === '#box-sk') headerEl.value = 'LAMPIRAN KEPUTUSAN KEPALA SEKOLAH';
        else if (aid === '#box-spt') headerEl.value = 'LAMPIRAN SURAT TUGAS KEPALA SEKOLAH';
        else headerEl.value = 'LAMPIRAN SURAT KEPALA SEKOLAH';
    }

    if (isSwitch) {
        $wrap.removeClass('d-none');
        $('#wrapLampiranGabungSwitch').removeClass('d-none');
        $('#chkLampiranGabung').prop('disabled', false);
        toggleLampiranGabung(false);
    } else if (isRadio) {
        let radioName = 'modeSpt';
        if (aid === '#box-suket') radioName = 'modeSuket';
        else if (aid === '#box-sis') radioName = 'modeSis';
        const mode = forcedRadioMode || $(`input[name="${radioName}"]:checked`).val() || 'sendirian';
        const isLampMode = (mode === 'lampiran');

        $wrap.toggleClass('d-none', !isLampMode);
        $('#wrapLampiranGabungSwitch').addClass('d-none');
        $('#chkLampiranGabung').prop('disabled', !isLampMode).prop('checked', isLampMode);
        toggleLampiranGabung(false);
    } else {
        $wrap.addClass('d-none');
        $('#chkLampiranGabung').prop('checked', false).prop('disabled', true);
        $('#panelLampiranGabung')
            .addClass('d-none')
            .find('input, select, textarea, button')
            .prop('disabled', true);
    }
}

function toggleAtasNama() {
    const isChecked = $('#switchAtasNama').is(':checked');
    $('#boxAtasNama').toggleClass('hide', !isChecked)
        .find('input, select, textarea').prop('disabled', !isChecked);
    if (typeof updateLiveSuratPreview === 'function') {
        updateLiveSuratPreview();
    }
}

function gantiFormSurat() {
    const t = $('#pilihJenisSurat option:selected').text().toLowerCase() || "";
    $('.form-box').addClass('d-none').find('input,textarea,select').prop('disabled', true);
    let aid = '#box-umum';
    if (t.includes('melaksanakan tugas') || t.includes('spmt') || t.includes('skmt')) { aid = '#box-spmt'; }
    else if (t.includes('pindah keluar') || t.includes('pindah sekolah') || (t.includes('pindah') && !t.includes('menerima'))) { aid = '#box-pindah-keluar'; }
    else if (t.includes('menerima siswa pindah') || t.includes('rekomendasi siap menerima') || t.includes('pindah masuk')) { aid = '#box-pindah-masuk'; }
    else if (t.includes('pemanggilan') || t.includes('panggilan orang tua')) { aid = '#box-panggilan-ortu'; }
    else if (t.includes('rekomendasi siswa') || t.includes('rekomendasi')) { aid = '#box-rekomendasi-siswa'; }
    else if (t.includes('berita acara')) { aid = '#box-berita-acara'; }
    else if (t.includes('kuasa')) { aid = '#box-kuasa'; }
    else if (t.includes('keterangan siswa') || t.includes('siswa')) { aid = '#box-sis'; }
    else if (t.includes('tugas') || t.includes('spt')) { aid = '#box-spt'; }
    else if (t.includes('sk') || t.includes('keputusan')) { aid = '#box-sk'; }
    else if (t.includes('perjalanan')) { aid = '#box-sppd'; }
    else if (t.includes('surat izin') || t.includes('izin')) { aid = '#box-izin'; }
    else if (t.includes('keterangan')) { aid = '#box-suket'; }
    else if (t.includes('nota')) { aid = '#box-nota'; }
    else if (t.includes('pengantar')) { aid = '#box-pengantar'; }
    else if (t.includes('undangan')) { aid = '#box-undangan'; }
    else if (t.includes('lampiran')) { aid = '#box-lampiran'; }
    $(aid).removeClass('d-none').find('input,textarea,select').prop('disabled', false);

    if (aid === '#box-spt') toggleModeSpt();
    else if (aid === '#box-suket') toggleModeSuket();
    else if (aid === '#box-sis') toggleModeSis();
    else {
        syncLampiranGabungUI(aid);
        try {
            const set = JSON.parse(localStorage.getItem('sidimas_settings') || '{}');
            if (aid === '#box-pindah-masuk') {
                if (!$('#inNpsnPindahMasuk').val() && set.npsn_sekolah) $('#inNpsnPindahMasuk').val(set.npsn_sekolah);
                if (!$('#inWilayahPindahMasuk').val()) {
                    const addr = String(set.alamat_sekolah || '');
                    const kecMatch = addr.match(/Kec(?:amatan)?\.?\s+([^,]+)/i);
                    const kabMatch = addr.match(/Kab(?:upaten)?\.?\s+([^,]+)/i);
                    const provMatch = addr.match(/Prov(?:insi)?\.?\s+([^,\d]+)/i);
                    const parts = [];
                    if (kecMatch) parts.push('Kecamatan ' + kecMatch[1].trim());
                    if (kabMatch) parts.push('Kabupaten ' + kabMatch[1].trim());
                    else if (set.kota_surat) parts.push('Kabupaten ' + String(set.kota_surat).trim());
                    if (provMatch) parts.push('Provinsi ' + provMatch[1].replace(/kode\s*pos.*$/i, '').trim());
                    if (parts.length) $('#inWilayahPindahMasuk').val(parts.join(', '));
                }
            } else if (aid === '#box-berita-acara') {
                if (!$('#inBaP1Nama').val() && set.kepsek_nama) $('#inBaP1Nama').val(set.kepsek_nama);
                if (!$('#inBaP1Nip').val() && set.kepsek_nip) $('#inBaP1Nip').val(set.kepsek_nip);
                if (!$('#inBaPimpinanRapat').val() && set.kepsek_nama) $('#inBaPimpinanRapat').val(set.kepsek_nama);
                const baPlace = $('#box-berita-acara input[name="baTempat"]');
                if (!baPlace.val() && set.nama_sekolah) baPlace.val(set.nama_sekolah);
                if (typeof toggleModeBeritaAcara === 'function') toggleModeBeritaAcara(false);
            } else if (aid === '#box-kuasa') {
                if (!$('#inKuasaPemberiNama').val() && set.kepsek_nama) $('#inKuasaPemberiNama').val(set.kepsek_nama);
                if (!$('#inKuasaPemberiNip').val() && set.kepsek_nip) $('#inKuasaPemberiNip').val(set.kepsek_nip);
                if (!$('#inKuasaPemberiUnitKerja').val() && set.nama_sekolah) $('#inKuasaPemberiUnitKerja').val(set.nama_sekolah);
                if (!$('#inKuasaPemberiAlamat').val() && set.alamat_sekolah) $('#inKuasaPemberiAlamat').val(set.alamat_sekolah);
                if (!$('#inKuasaPenerimaUnitKerja').val() && set.nama_sekolah) $('#inKuasaPenerimaUnitKerja').val(set.nama_sekolah);
                if (!$('#inKuasaPenerimaAlamat').val() && set.alamat_sekolah) $('#inKuasaPenerimaAlamat').val(set.alamat_sekolah);
            }
        } catch (_) { }
    }

    // Logika memunculkan Tembusan untuk jenis surat tertentu
    const showTembusan = ['umum', 'dinas', 'undangan', 'keputusan', 'sk', 'tugas', 'spmt', 'skmt', 'nota', 'izin', 'pemanggilan', 'panggilan'].some(k => t.includes(k));
    if (showTembusan) {
        $('#box-tembusan').removeClass('d-none').find('textarea').prop('disabled', false);
    } else {
        $('#box-tembusan').addClass('d-none').find('textarea').prop('disabled', true);
    }

    // Auto-fill Kode Klasifikasi default jika belum dipilih user
    const kodeSekarang = $('#selKodeArsip').val();
    if (!kodeSekarang) {
        const tryKodeList = t.includes('pindah') ? ['400.3.10', '400.3.8'] : ['400.3.8'];
        let found = false;
        for (const targetKode of tryKodeList) {
            $('#selKodeArsip option').each(function () {
                const val = $(this).val();
                if (val === targetKode || val.startsWith(targetKode)) {
                    $('#selKodeArsip').val(val).trigger('change');
                    found = true;
                    return false;
                }
            });
            if (found) break;
        }
        if (!found) {
            let keywords = '';
            if (t.includes('undangan')) keywords = 'undangan';
            else if (t.includes('keputusan') || t.includes('sk')) keywords = 'keputusan';
            else if (t.includes('perjalanan') || t.includes('sppd')) keywords = 'perjalanan';
            else if (t.includes('tugas') || t.includes('spt')) keywords = 'tugas';
            else if (t.includes('keterangan') || t.includes('suket')) keywords = 'keterangan';
            else if (t.includes('izin')) keywords = 'izin';
            else if (t.includes('nota')) keywords = 'nota';
            else if (t.includes('pengantar')) keywords = 'pengantar';

            if (keywords) {
                $('#selKodeArsip option').each(function () {
                    if ($(this).text().toLowerCase().includes(keywords)) {
                        $('#selKodeArsip').val($(this).val()).trigger('change');
                        found = true;
                        return false;
                    }
                });
            }
        }
    }

    window.lastGeneratedKendaliId = null;
    loadAutoNumber();
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}


function loadAutoNumber() {
    const computeLocalAutoNumber = () => {
        localDB.suratKeluar.toArray().then(surat => {
            const currentYear = new Date().getFullYear();
            let maxNo = 0;
            (surat || []).forEach(s => {
                if (s && s.tglSurat) {
                    const y = parseInt(String(s.tglSurat).slice(0, 4), 10);
                    if (!isNaN(y) && y !== currentYear) return;
                }
                if (s && s.noSurat) {
                    const parts = String(s.noSurat).split('/');
                    const candidate = (parts.length >= 2 && /^\d{1,4}$/.test(parts[0].trim()))
                        ? parts[0]
                        : (parts.length >= 2 ? parts[1] : parts[0]);
                    const num = parseInt(String(candidate || '').trim(), 10);
                    if (!isNaN(num) && num < 10000 && num > maxNo) { maxNo = num; }
                }
            });
            const nextNoStr = String(maxNo + 1).padStart(3, '0');
            if ($('#inpNoUrut').val() === "") { $('#inpNoUrut').val(nextNoStr); }

            const sStr = localStorage.getItem('sidimas_settings');
            if (sStr) {
                try {
                    const set = JSON.parse(sStr);
                    if (set.kode_lembaga) { $('#inpKodeSekolah').val(set.kode_lembaga); }
                } catch (e) { }
            }
            updatePreview();
        }).catch(() => {
            if ($('#inpNoUrut').val() === "") { $('#inpNoUrut').val("001"); }
            updatePreview();
        });
    };

    if (typeof isAppOnline === 'function' && isAppOnline()) {
        apiCall('getAutoNumberData').then(r => {
            if (r && r.success) {
                if ($('#inpNoUrut').val() === "") { $('#inpNoUrut').val(r.nextNo); }
                if (r.kodeSekolah) $('#inpKodeSekolah').val(r.kodeSekolah);
                updatePreview();
            } else {
                computeLocalAutoNumber();
            }
        }).catch(() => {
            computeLocalAutoNumber();
        });
    } else {
        computeLocalAutoNumber();
    }
}
function updatePreview() {
    const d = new Date();
    const romawi = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][d.getMonth()];
    const format = $('input[name="formatNomor"]:checked').val();
    
    // Status Switch Variabel Bulan
    const useBulan = $('#switchBulan').length ? $('#switchBulan').is(':checked') : true;

    // Perbarui indikator teks di radio label & badge switch
    if (useBulan) {
        $('.var-bulan-sep').text(' / Bulan / ');
        $('#lblStatusBulan').text('ON').removeClass('text-muted').addClass('text-success');
    } else {
        $('.var-bulan-sep').text(' / ');
        $('#lblStatusBulan').text('OFF').removeClass('text-success').addClass('text-muted');
    }

    const kode = $('#selKodeArsip').val() || '...';
    const noUrut = $('#inpNoUrut').val() || '...';
    const kodeLembaga = $('#inpKodeSekolah').val() || '...';
    const tahun = d.getFullYear();
    const partBulan = useBulan ? `/${romawi}` : '';
    
    let f = '';
    if (format === 'format2') {
        f = `${noUrut}/${kode}/${kodeLembaga}${partBulan}/${tahun}`;
    } else {
        f = `${kode}/${noUrut}/${kodeLembaga}${partBulan}/${tahun}`;
    }
    $('#previewNomor').text(f);
    $('#nomorFull').val(f);
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}
function parseLocalDate(val) {
    if (!val) return new Date(NaN);
    const s = String(val).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s);
}
function updateTanggalSurat() { const v = $('#inpTglSurat').val(); if (v) { const tgl = parseLocalDate(v).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); const kota = $('#inpTempatTitimangsa').val() || "Tempat"; $('#tanggalSuratFull').val(kota + ", " + tgl); } }
function updateTanggalSaja(triggerLivePreview = true) { const v = $('#inpTglSaja').val(); if (v) { const d = parseLocalDate(v); $('#valTglSaja').val(d.toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' })); $('#inpTglSurat').val(v); updateTanggalSurat(); } if (triggerLivePreview && typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview(); }
function updateHariAcara() { 
    const v = $('#inpTglAcara').val(); 
    const v2 = $('#inpTglAcaraSelesai').val(); 
    if (v) { 
        $('#valHariAcara').val(formatHariRentangIndo(v, v2)); 
        $('#valTglAcaraIndo').val(formatRentangTglIndo(v, v2)); 
    } 
}

function updateTanggalPanggilan() {
    const v = $('#inpPanggilanTgl').val();
    if (v && typeof formatHariIndo === 'function' && typeof formatTglIndo === 'function') {
        $('#valHariAcara').val(formatHariIndo(v));
        $('#valTglAcaraIndo').val(formatTglIndo(v));
    }
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

function updateTanggalBeritaAcara() {
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

const PRESET_UMUM_DATA = {
    permohonan_narasumber: {
        perihal: 'Permohonan Kesediaan Menjadi Narasumber',
        sifat: 'Penting',
        lampiran: '1 berkas',
        isi: 'Dalam rangka meningkatkan kompetensi serta wawasan pendidik dan tenaga kependidikan, kami bermaksud menyelenggarakan kegiatan Workshop / Penguatan Kapasitas Sekolah. Sehubungan dengan hal tersebut, kami memohon kesediaan Bapak/Ibu untuk berkenan hadir sebagai Narasumber pada kegiatan dimaksud.',
        penutup: 'Demikian permohonan ini kami sampaikan. Atas kesediaan dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.'
    },
    peminjaman_tempat: {
        perihal: 'Permohonan Izin Peminjaman Tempat / Sarana Prasarana',
        sifat: 'Penting',
        lampiran: '-',
        isi: 'Dalam rangka mendukung kelancaran pelaksanaan kegiatan sekolah, bersama ini kami mengajukan permohonan izin peminjaman tempat/sarana prasarana sebagaimana jadwal dan rincian kegiatan yang kami rencanakan.',
        penutup: 'Demikian permohonan ini disampaikan, atas perhatian dan perkenannya diucapkan terima kasih.'
    },
    usulan_berkala: {
        perihal: 'Usulan Kenaikan Gaji Berkala (KGB)',
        sifat: 'Penting',
        lampiran: '1 berkas',
        isi: 'Dengan hormat, bersama ini kami sampaikan berkas usulan Kenaikan Gaji Berkala (KGB) bagi pegawai / guru pada unit kerja kami yang telah memenuhi masa kerja dan persyaratan administrasi sesuai ketentuan peraturan perundang-undangan yang berlaku.',
        penutup: 'Demikian usulan ini disampaikan untuk dapat diproses lebih lanjut. Atas perhatiannya diucapkan terima kasih.'
    },
    usulan_pangkat: {
        perihal: 'Usulan Kenaikan Pangkat Guru / Tenaga Kependidikan',
        sifat: 'Penting',
        lampiran: '1 berkas',
        isi: 'Bersama ini kami mengajukan berkas usulan kenaikan pangkat bagi Pegawai Negeri Sipil (PNS) / PPPK pada sekolah kami yang telah memenuhi persyaratan angka kredit dan masa kerja sesuai ketentuan.',
        penutup: 'Demikian usulan ini kami sampaikan sebagai bahan pertimbangan dan tindak lanjut sebagaimana mestinya.'
    },
    usulan_bantuan: {
        perihal: 'Usulan Permohonan Bantuan Sarana Prasarana Sekolah',
        sifat: 'Penting',
        lampiran: '1 berkas proposal',
        isi: 'Dalam rangka menunjang mutu layanan pendidikan dan kenyamanan kegiatan belajar mengajar di sekolah kami, bersama ini kami mengajukan permohonan bantuan pengadaan/rehabilitasi sarana prasarana sekolah beserta dokumen pendukung terlampir.',
        penutup: 'Demikian permohonan bantuan ini kami ajukan, besar harapan kami agar usulan ini dapat dikabulkan. Terima kasih.'
    },
    permohonan_dispensasi: {
        perihal: 'Permohonan Izin / Dispensasi Peserta Didik',
        sifat: 'Penting',
        lampiran: '-',
        isi: 'Sehubungan dengan keikutsertaan peserta didik kami pada kegiatan resmi pembinaan/lomba tingkat daerah maupun nasional, bersama ini kami memohon izin/dispensasi bagi peserta didik terkait pada tanggal pelaksanaan kegiatan.',
        penutup: 'Demikian surat permohonan ini kami sampaikan, atas izin dan kerja samanya kami ucapkan terima kasih.'
    },
    pemberitahuan_kegiatan: {
        perihal: 'Pemberitahuan Pelaksanaan Kegiatan Sekolah',
        sifat: 'Biasa',
        lampiran: '-',
        isi: 'Dengan hormat, bersama ini kami sampaikan pemberitahuan pelaksanaan kegiatan akademik/non-akademik sekolah agar dapat diketahui, dipersiapkan, dan ditindaklanjuti sesuai jadwal yang telah ditetapkan.',
        penutup: 'Demikian pemberitahuan ini kami sampaikan untuk menjadi maklum.'
    },
    usulan_bos: {
        perihal: 'Pengajuan Pencairan / Laporan Realisasi Dana BOS',
        sifat: 'Penting',
        lampiran: '1 berkas',
        isi: 'Dengan hormat, bersama ini kami sampaikan berkas permohonan pencairan dan/atau laporan pertanggungjawaban realisasi anggaran Dana Bantuan Operasional Satuan Pendidikan (BOSP/BOS) tahap berjalan pada satuan pendidikan kami.',
        penutup: 'Demikian pengajuan ini disampaikan untuk diproses sesuai ketentuan yang berlaku. Terima kasih.'
    }
};

function applyPresetUmum(key) {
    const p = PRESET_UMUM_DATA[key];
    if (!p) return;
    const $box = $('#box-umum');
    $box.find('[name="perihal"]').val(p.perihal);
    $box.find('[name="sifatSurat"]').val(p.sifat);
    $box.find('[name="lampiranSurat"]').val(p.lampiran);
    $box.find('[name="isiUmum"]').val(p.isi);
    $box.find('[name="isiPenutup"]').val(p.penutup);
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

const PRESET_SISWA_DATA = {
    aktif: 'Adalah benar peserta didik aktif yang tercatat pada semester berjalan di sekolah ini dan mengikuti kegiatan pembelajaran dengan baik.',
    kelakuan_baik: 'Adalah benar peserta didik aktif di sekolah ini yang selama mengikuti pendidikan berkelakuan baik, menaati tata tertib sekolah, serta tidak pernah terlibat penyalahgunaan narkotika maupun tindakan pelanggaran hukum.',
    kurang_mampu: 'Adalah benar peserta didik sekolah ini yang berasal dari keluarga kurang mampu / ekonomi lemah sehingga layak dipertimbangkan untuk memperoleh keringanan biaya atau bantuan sosial pendidikan.',
    berprestasi: 'Adalah benar peserta didik aktif di sekolah ini yang memiliki prestasi akademik dan/atau non-akademik yang membanggakan serta menunjukkan dedikasi tinggi selama mengikuti pendidikan.',
    pip_kip: 'Adalah benar peserta didik terdaftar aktif pada Dapodik sekolah ini, surat keterangan ini diterbitkan untuk keperluan verifikasi dan pengajuan Program Indonesia Pintar (PIP) / Kartu Indonesia Pintar (KIP) / Beasiswa.',
    tunjangan_ortu: 'Adalah benar peserta didik aktif yang masih menjadi tanggungan orang tua/wali tersebut di atas, surat ini diterbitkan untuk kelengkapan administrasi tunjangan gaji / pensiun orang tua (KP4).',
    belum_beasiswa: 'Adalah benar peserta didik aktif pada sekolah ini dan hingga surat keterangan ini diterbitkan yang bersangkutan belum pernah / tidak sedang menerima beasiswa dari sumber anggaran lain.'
};

function applyPresetSiswa(key) {
    const text = PRESET_SISWA_DATA[key];
    if (!text) return;
    $('#box-sis [name="siswaKet"]').val(text);
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

function applyPresetPanggilan(key) {
    const map = {
        konsultasi_akademik: 'Konsultasi perkembangan prestasi belajar dan kemajuan akademik peserta didik',
        kedisiplinan: 'Pembinaan kedisiplinan, sikap, dan kepatuhan tata tertib peserta didik',
        absensi: 'Klarifikasi tingkat kehadiran / absensi dan pendampingan peserta didik',
        persiapan_ujian: 'Koordinasi persiapan pelaksanaan ujian, kelulusan, dan kelanjutan studi'
    };
    if (map[key]) {
        $('#inPanggilanKeperluan').val(map[key]);
        if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
    }
}

function applyPresetRekomendasi(key) {
    const map = {
        beasiswa_kip: 'Berdasarkan catatan prestasi, keaktifan belajar, serta kondisi keluarga peserta didik di atas, sekolah merekomendasikan yang bersangkutan untuk dapat diterima sebagai calon penerima Beasiswa / Program Indonesia Pintar (PIP) / KIP sesuai ketentuan yang berlaku.',
        lomba: 'Peserta didik tersebut memiliki minat, bakat, kesiapan mental, serta kompetensi yang memadai, sehingga kami rekomendasikan sebagai delegasi/utusan resmi sekolah dalam ajang Lomba / Olimpiade / Kompetisi siswa.',
        studi_lanjut: 'Peserta didik tersebut tercatat aktif dengan capaian akademik baik dan berkelakuan baik, sehingga layak direkomendasikan untuk mengikuti seleksi masuk sekolah lanjutan / SNBP / Perguruan Tinggi.',
        pkl_magang: 'Peserta didik tersebut memiliki kedisiplinan dan keterampilan dasar yang baik, sehingga kami rekomendasikan untuk melaksanakan kegiatan Praktik Kerja Lapangan (PKL) / Magang / Pertukaran Pelajar.'
    };
    if (map[key]) {
        $('#txtRekomendasiIsi').val(map[key]);
        if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
    }
}

function toggleModeBeritaAcara(triggerPreview = true) {
    const $box = $('#box-berita-acara');
    if (!$box.length || $box.hasClass('d-none')) return;
    const mode = $('input[name="baMode"]:checked').val() || 'rapat';
    const isDuaPihak = (mode === 'dua_pihak');

    $('#baAreaRapat')
        .toggleClass('hide', isDuaPihak)
        .find('input, textarea, select').prop('disabled', isDuaPihak);
    $('#baAreaDuaPihak')
        .toggleClass('hide', !isDuaPihak)
        .find('input, textarea, select').prop('disabled', !isDuaPihak);
    $('#lblBaUraian').text(isDuaPihak ? 'Uraian Serah Terima / Kesepakatan (Pihak I & II)' : 'Hasil / Keputusan Rapat');

    if (triggerPreview && typeof updateLiveSuratPreview === 'function') {
        updateLiveSuratPreview();
    }
}

function applyPresetBeritaAcara(key) {
    const map = {
        serah_terima_barang: {
            mode: 'dua_pihak',
            judul: 'SERAH TERIMA BARANG / INVENTARIS SEKOLAH',
            uraian: 'Pihak Pertama menyerahkan barang / sarana inventaris sekolah kepada Pihak Kedua dalam kondisi baik, lengkap, dan sesuai daftar rincian untuk dimanfaatkan dalam menunjang kegiatan pendidikan.'
        },
        rapat_sekolah: {
            mode: 'rapat',
            judul: 'PELAKSANAAN RAPAT DEWAN GURU DAN TENAGA KEPENDIDIKAN',
            agenda: 'Rapat koordinasi dewan guru pembahasan program kerja, pembagian tugas, dan evaluasi kegiatan belajar mengajar',
            peserta: 'Kepala Sekolah, Dewan Guru, Komite Sekolah, dan Staf Tata Usaha',
            uraian: 'Rapat berlangsung lancar dan menghasilkan kesepakatan bersama antara lain: pembagian tugas mengajar, jadwal evaluasi pembelajaran, serta tindak lanjut program kerja sekolah semester berjalan.'
        },
        ujian_sekolah: {
            mode: 'rapat',
            judul: 'PELAKSANAAN UJIAN / ASESMEN SEKOLAH',
            agenda: 'Pelaksanaan dan evaluasi Asesmen / Ujian Sekolah tingkat satuan pendidikan',
            peserta: 'Panitia Ujian, Pengawas Ruang, Proktor, dan Teknisi',
            uraian: 'Seluruh rangkaian Asesmen / Ujian Sekolah telah dilaksanakan dengan tertib, lancar, aman, dan sesuai tata tertib serta jadwal pengawasan yang ditetapkan tanpa kendala berarti.'
        },
        sertijab: {
            mode: 'dua_pihak',
            judul: 'SERAH TERIMA JABATAN / TUGAS TAMBAHAN',
            uraian: 'Pihak Pertama dan Pihak Kedua telah melaksanakan serah terima tugas tambahan/jabatan pengelolaan sekolah beserta dokumen dan arsip pertanggungjawabannya.'
        },
        pemusnahan: {
            mode: 'rapat',
            judul: 'PENGHAPUSAN / PEMUSNAHAN ARSIP DAN BARANG INVENTARIS',
            agenda: 'Pemeriksaan dan pemusnahan arsip / barang inventaris yang telah habis masa retensi atau rusak berat',
            peserta: 'Tim Pemeriksa / Penghapusan Aset Sekolah dan Saksi-Saksi',
            uraian: 'Tim telah melakukan pemeriksaan fisik serta pencatatan barang/arsip yang dihapuskan sebagaimana daftar terlampir sesuai ketentuan peraturan perundang-undangan yang berlaku.'
        }
    };
    const item = map[key];
    if (!item) return;
    if (item.mode) {
        $(`input[name="baMode"][value="${item.mode}"]`).prop('checked', true);
    }
    $('#inBaJudul').val(item.judul);
    if (item.agenda !== undefined) $('#inBaAgenda').val(item.agenda);
    if (item.peserta !== undefined) $('#inBaPeserta').val(item.peserta);
    $('#txtBaUraian').val(item.uraian);
    toggleModeBeritaAcara(false);
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

function applyPresetKuasa(key) {
    const map = {
        pencairan_bos: 'Untuk mengurus administrasi, menandatangani kuitansi/dokumen terkait, serta melakukan penarikan/pencairan Dana Bantuan Operasional Sekolah (BOS/BOSP) pada bank penyalur resmi sekolah sesuai ketentuan yang berlaku.',
        urus_dinas: 'Untuk menyerahkan, mengambil, menandatangani tanda terima, serta melakukan verifikasi dan validasi berkas administrasi kedinasan/Dapodik sekolah pada Dinas Pendidikan.',
        ambil_ijazah: 'Untuk melakukan pengambilan blangko ijazah, SKHU, dan/atau dokumen resmi kelulusan peserta didik di Dinas Pendidikan sesuai data kelulusan sekolah.',
        wakil_rapat: 'Untuk menghadiri serta mewakili Pemberi Kuasa dalam rapat koordinasi/kegiatan resmi kedinasan serta mengambil langkah koordinatif sesuai arahan sekolah.'
    };
    if (map[key]) {
        $('#txtKuasaKeperluan').val(map[key]);
        if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
    }
}

/**
 * Mengonversi string tanggal yyyy-mm-dd menjadi format Indonesia panjang.
 * Contoh: '2026-07-02' → '02 Juli 2026'
 */
function formatTglIndo(rawDate) {
    if (!rawDate) return '';
    // Tambahkan 'T00:00:00' agar tidak terjadi offset timezone
    const d = new Date(rawDate + 'T00:00:00');
    if (isNaN(d)) return rawDate; // Kembalikan apa adanya jika tidak valid
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
}

/**
 * Mengonversi string tanggal yyyy-mm-dd menjadi nama hari dalam Bahasa Indonesia.
 * Contoh: '2026-07-02' → 'Kamis'
 */
function formatHariIndo(rawDate) {
    if (!rawDate) return '';
    const d = new Date(rawDate + 'T00:00:00');
    if (isNaN(d)) return '';
    return d.toLocaleDateString('id-ID', { weekday: 'long' });
}

/**
 * Menghasilkan format rentang tanggal Indonesia yang cerdas.
 * - 1 hari  : '6 Juli 2026'
 * - Bln sama: '6-9 Juli 2026'
 * - Bln beda: '6 Juli - 9 Agustus 2026'
 */
function formatRentangTglIndo(tglMulai, tglSelesai) {
    if (!tglMulai) return '';
    const dMulai = new Date(tglMulai + 'T00:00:00');
    if (isNaN(dMulai)) return tglMulai;

    const optsHari = { day: 'numeric' };
    const optsBln = { month: 'long' };
    const optsThn = { year: 'numeric' };
    const optsLengkap = { day: 'numeric', month: 'long', year: 'numeric' };

    // Jika tidak ada tanggal selesai atau sama dengan tanggal mulai
    if (!tglSelesai || tglSelesai === tglMulai) {
        return dMulai.toLocaleDateString('id-ID', optsLengkap);
    }

    const dSelesai = new Date(tglSelesai + 'T00:00:00');
    if (isNaN(dSelesai)) return dMulai.toLocaleDateString('id-ID', optsLengkap);

    const bulanMulai = dMulai.getMonth();
    const bulanSelesai = dSelesai.getMonth();
    const tahunMulai = dMulai.getFullYear();
    const tahunSelesai = dSelesai.getFullYear();

    if (tahunMulai === tahunSelesai && bulanMulai === bulanSelesai) {
        // Bulan & tahun sama: '6 s.d. 9 Juli 2026'
        const tgl1 = dMulai.toLocaleDateString('id-ID', optsHari);
        const tgl2 = dSelesai.toLocaleDateString('id-ID', optsHari);
        const bln = dMulai.toLocaleDateString('id-ID', optsBln);
        const thn = dMulai.toLocaleDateString('id-ID', optsThn);
        return `${tgl1} s.d. ${tgl2} ${bln} ${thn}`;
    } else {
        // Beda bulan atau tahun: '6 Juli s.d. 9 Agustus 2026'
        return `${dMulai.toLocaleDateString('id-ID', optsLengkap)} s.d. ${dSelesai.toLocaleDateString('id-ID', optsLengkap)}`;
    }
}

/**
 * Menghasilkan format rentang hari Indonesia.
 * - 1 hari  : 'Selasa'
 * - Beda hari: 'Selasa s.d. Kamis'
 */
function formatHariRentangIndo(tglMulai, tglSelesai) {
    if (!tglMulai) return '';
    const dMulai = new Date(tglMulai + 'T00:00:00');
    if (isNaN(dMulai)) return '';
    const h1 = dMulai.toLocaleDateString('id-ID', { weekday: 'long' });

    if (!tglSelesai || tglSelesai === tglMulai) {
        return h1;
    }

    const dSelesai = new Date(tglSelesai + 'T00:00:00');
    if (isNaN(dSelesai)) return h1;
    const h2 = dSelesai.toLocaleDateString('id-ID', { weekday: 'long' });

    return `${h1} s.d. ${h2}`;
}

/* ── INJEKSI KOP SURAT OFFLINE (Tanpa library, murni DOCX XML) ── */
function injectKopSuratOffline(zip, s, forceLandscape = false) {
    const EMU = 640080; // ~70px * 9144 EMU/pixel agar proporsional dan rapi

    // Konversi base64 ke Uint8Array untuk dimasukkan ke zip
    function b64ToBytes(b64) {
        const clean = b64.replace(/^data:image\/(png|jpg|jpeg|gif|webp);base64,/i, '');
        const bs = atob(clean);
        const bytes = new Uint8Array(bs.length);
        for (let i = 0; i < bs.length; i++) bytes[i] = bs.charCodeAt(i);
        return bytes;
    }

    // Buat XML elemen <w:drawing> untuk menempatkan gambar inline
    function makeDrawXml(rId, picId) {
        return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${EMU}" cy="${EMU}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${picId}" name="KopImg${picId}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${picId}" name="KopImg${picId}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${EMU}" cy="${EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
    }

    // Baca rels sekali, tambahkan kedua relasi, lalu tulis kembali
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (!relsFile) return;
    let relsStr = relsFile.asText();

    let rId1 = '';
    let rId2 = '';

    if (s.logo_instansi && s.logo_instansi.length > 50) {
        try {
            zip.file('word/media/kop_logo1.png', b64ToBytes(s.logo_instansi));
            relsStr = relsStr.replace('</Relationships>',
                '<Relationship Id="rIdKopL1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/kop_logo1.png"/></Relationships>');
            rId1 = 'rIdKopL1';
        } catch (e) { console.warn('Logo1 gagal:', e); }
    }

    if (s.logo_sekolah && s.logo_sekolah.length > 50) {
        try {
            zip.file('word/media/kop_logo2.png', b64ToBytes(s.logo_sekolah));
            relsStr = relsStr.replace('</Relationships>',
                '<Relationship Id="rIdKopL2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/kop_logo2.png"/></Relationships>');
            rId2 = 'rIdKopL2';
        } catch (e) { console.warn('Logo2 gagal:', e); }
    }

    zip.file('word/_rels/document.xml.rels', relsStr);

    let xmlStr = zip.file('word/document.xml').asText();
    const isDocLandscape = Boolean(forceLandscape) || /w:orient="landscape"/i.test(xmlStr);
    const lenBonus = isDocLandscape ? 14 : 0;

    // Helper: paragraf tengah kop yang rapat & rapi
    function pTxt(text, bold, sz, afterSp = 12) {
        if (!text) return '';
        const b = bold ? '<w:b/><w:bCs/>' : '';
        return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="${afterSp}" w:before="0" w:line="220" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>${b}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</w:t></w:r></w:p>`;
    }

    const cleanInstansi = String(s.nama_instansi || '').trim().toUpperCase();
    const cleanOpd = String(s.nama_opd || '').trim().toUpperCase();
    const cleanSekolah = String(s.nama_sekolah || '').trim().toUpperCase();
    const cleanAlamat = String(s.alamat_sekolah || '').trim();

    // Penyesuaian ukuran font otomatis agar instansi & nama sekolah tampil sebaris (kecuali sangat panjang)
    const szInstansi = cleanInstansi.length <= (38 + lenBonus) ? 26 : (cleanInstansi.length <= (48 + lenBonus) ? 24 : 22);
    const szOpd = cleanOpd.length <= (40 + lenBonus) ? 24 : (cleanOpd.length <= (50 + lenBonus) ? 22 : 20);
    const szSekolah = cleanSekolah.length <= (28 + lenBonus) ? 32 : (cleanSekolah.length <= (35 + lenBonus) ? 28 : (cleanSekolah.length <= (44 + lenBonus) ? 24 : 22));
    const szAlamat = cleanAlamat.length <= (64 + lenBonus) ? 18 : (cleanAlamat.length <= (82 + lenBonus) ? 16 : 14);

    let tengah = '';
    if (cleanInstansi) tengah += pTxt(cleanInstansi, true, szInstansi, 10);
    if (cleanOpd) tengah += pTxt(cleanOpd, true, szOpd, 10);
    if (cleanSekolah) tengah += pTxt(cleanSekolah, true, szSekolah, 20);
    if (cleanAlamat) tengah += pTxt(cleanAlamat, false, szAlamat, 10);

    const kontakParts = [
        s.telp_sekolah && String(s.telp_sekolah).trim() && ('Telp: ' + String(s.telp_sekolah).trim()),
        s.email_sekolah && String(s.email_sekolah).trim() && ('Email: ' + String(s.email_sekolah).trim()),
        s.website_sekolah && String(s.website_sekolah).trim() && ('Website: ' + String(s.website_sekolah).trim())
    ].filter(Boolean);
    if (kontakParts.length > 0) {
        const joinedKontak = kontakParts.join(' | ');
        if (joinedKontak.length <= (84 + lenBonus)) {
            tengah += pTxt(joinedKontak, false, 16, 0);
        } else if (joinedKontak.length <= (100 + lenBonus)) {
            tengah += pTxt(joinedKontak, false, 14, 0);
        } else if (kontakParts.length === 3) {
            // Pecah rapi pada batas pemisah bila 3 kontak terlalu panjang, bukan terpotong di tengah label
            const line1 = kontakParts[0] + ' | ' + kontakParts[1];
            const line2 = kontakParts[2];
            tengah += pTxt(line1, false, line1.length <= (84 + lenBonus) ? 16 : 14, 8);
            tengah += pTxt(line2, false, line2.length <= (84 + lenBonus) ? 16 : 14, 0);
        } else {
            tengah += pTxt(joinedKontak, false, 14, 0);
        }
    }

    const totalDxa = isDocLandscape ? 15000 : 9600;
    const hasAnyLogo = Boolean(rId1 || rId2);
    // Skala OOXML w:type="pct" adalah per-50 persen (5000 = 100%); 650/3700/650 = 13%/74%/13% agar kolom tengah lebar penuh
    const sidePct = hasAnyLogo ? 650 : 0;
    const midPct = 5000 - (sidePct * 2);
    const sideDxa = hasAnyLogo ? Math.round(totalDxa * 0.13) : 0;
    const midDxa = totalDxa - (sideDxa * 2);

    const buildKopTableXml = (pic1Id, pic2Id) => {
        const tblBorders = `<w:tblBorders>` +
            `<w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
            `<w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
            `<w:bottom w:val="double" w:sz="12" w:space="0" w:color="000000"/>` +
            `<w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
            `<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
            `<w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
            `</w:tblBorders>`;
        const tblPr = `<w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:jc w:val="center"/>` +
            `<w:tblLayout w:type="fixed"/>${tblBorders}` +
            `<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="40" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr>`;

        if (!hasAnyLogo) {
            return `<w:tbl>${tblPr}<w:tblGrid><w:gridCol w:w="${totalDxa}"/></w:tblGrid><w:tr>` +
                `<w:tc><w:tcPr><w:tcW w:w="5000" w:type="pct"/><w:vAlign w:val="center"/></w:tcPr>${tengah || '<w:p/>'}</w:tc>` +
                `</w:tr></w:tbl><w:p><w:pPr><w:spacing w:after="60" w:before="0"/></w:pPr></w:p>`;
        }

        const l1 = rId1 ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0" w:before="0"/></w:pPr><w:r>${makeDrawXml(rId1, pic1Id)}</w:r></w:p>` : `<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>`;
        const l2 = rId2 ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0" w:before="0"/></w:pPr><w:r>${makeDrawXml(rId2, pic2Id)}</w:r></w:p>` : `<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>`;
        return `<w:tbl>${tblPr}` +
            `<w:tblGrid><w:gridCol w:w="${sideDxa}"/><w:gridCol w:w="${midDxa}"/><w:gridCol w:w="${sideDxa}"/></w:tblGrid>` +
            `<w:tr>` +
            `<w:tc><w:tcPr><w:tcW w:w="${sidePct}" w:type="pct"/><w:vAlign w:val="center"/></w:tcPr>${l1}</w:tc>` +
            `<w:tc><w:tcPr><w:tcW w:w="${midPct}" w:type="pct"/><w:vAlign w:val="center"/></w:tcPr>${tengah || '<w:p/>'}</w:tc>` +
            `<w:tc><w:tcPr><w:tcW w:w="${sidePct}" w:type="pct"/><w:vAlign w:val="center"/></w:tcPr>${l2}</w:tc>` +
            `</w:tr></w:tbl>` +
            `<w:p><w:pPr><w:spacing w:after="60" w:before="0"/></w:pPr></w:p>`;
    };

    // Suntikkan di awal <w:body> dan pada penanda halaman ke-2 jika ada
    const kopXml = buildKopTableXml(901, 902);
    const bodyMatch = xmlStr.match(/<w:body[^>]*>/);
    if (bodyMatch) {
        const idx = xmlStr.indexOf(bodyMatch[0]) + bodyMatch[0].length;
        xmlStr = xmlStr.slice(0, idx) + kopXml + xmlStr.slice(idx);
    }
    const markerKop = '{KOP_SURAT_DINAMIS}';
    if (xmlStr.includes(markerKop)) {
        const kopXml2 = buildKopTableXml(903, 904);
        const mIdx = xmlStr.indexOf(markerKop);
        const startTag = Math.max(xmlStr.lastIndexOf('<w:p ', mIdx), xmlStr.lastIndexOf('<w:p>', mIdx));
        const endTag = xmlStr.indexOf('</w:p>', mIdx);
        if (startTag !== -1 && endTag !== -1) {
            xmlStr = xmlStr.slice(0, startTag) + kopXml2 + xmlStr.slice(endTag + 6);
        } else {
            xmlStr = xmlStr.replace(markerKop, '');
        }
    }
    zip.file('word/document.xml', xmlStr);
}

function submitGenerate(e) {
    e.preventDefault();
    if (!$('#inpTglSurat').val()) { Swal.fire('Info', 'Tgl Surat wajib diisi', 'warning'); return; }

    const templateName = $('#pilihJenisSurat').val();
    if (!templateName) { Swal.fire('Info', 'Pilih jenis surat/template terlebih dahulu', 'warning'); return; }

    setBtnLoading('#btnGen', true, 'Memproses...');
    updatePreview(); updateTanggalSurat(); updateTanggalSaja(); updateHariAcara();
    const fd = new FormData(e.target);
    const dataObj = {};
    for (let [key, value] of fd.entries()) {
        if (dataObj[key] !== undefined) {
            if (!Array.isArray(dataObj[key])) dataObj[key] = [dataObj[key]];
            dataObj[key].push(value);
        } else {
            dataObj[key] = value;
        }
    }

    // Bersihkan nilai: jika satu nama input muncul beberapa kali (karena template berbeda memakai nama field yang sama),
    // pilih nilai yang terisi teks tidak kosong.
    for (let key in dataObj) {
        if (Array.isArray(dataObj[key])) {
            const valid = dataObj[key].find(v => typeof v === 'string' && v.trim() !== '');
            dataObj[key] = (valid !== undefined) ? valid : '';
        }
    }

    // Pastikan field penting nomor surat, kode klasifikasi, dan template terisi
    dataObj.nomorFull = $('#nomorFull').val() || dataObj.nomorFull || '';
    dataObj.kodeKlasifikasi = $('#selKodeArsip').val() || dataObj.kodeKlasifikasi || '';
    dataObj.pilihJenisSurat = templateName || dataObj.pilihJenisSurat || '';

    // Baca tabel dinamis jika form box-lampiran aktif ATAU jika template adalah lampiran ATAU jika tabel memiliki baris
    const isLampiranBox = !$('#box-lampiran').hasClass('d-none') || (templateName && /lampiran/i.test(templateName));
    const hasTblLampiranRows = $('#tblDynamicLampiran tbody tr').length > 0;
    if (isLampiranBox || hasTblLampiranRows) {
        const tableData = readDynamicTableArray('#tblDynamicLampiran');
        if (tableData.length > 0) {
            const jsonTable = JSON.stringify(tableData);
            dataObj.dataTabelLampiran = jsonTable;
            $('#dataTabelLampiran').val(jsonTable);
        }
    }
    syncIntegratedLampiranToDataObj(dataObj);

    showLoadingTimer2('Membuat Dokumen Secara Offline...');

    // Load template .docx (Via Electron IPC jika Desktop, atau Fetch jika Web Browser)
    let loadTemplatePromise;
    if (typeof window.sidimas !== 'undefined' && window.sidimas.readTemplate) {
        loadTemplatePromise = window.sidimas.readTemplate(templateName);
    } else {
        loadTemplatePromise = fetch(`templates/${templateName}`)
            .then(res => {
                if (!res.ok) return fetch(`user-templates/${templateName}`);
                return res;
            })
            .then(res => {
                if (!res.ok) throw new Error(`Template ${templateName} tidak ditemukan.`);
                return res.arrayBuffer();
            });
    }

    loadTemplatePromise
        .then(async content => {
            const zip = new PizZip(content);

            // Ambil data Pengaturan lebih awal untuk injeksi kop
            const sStrKop = localStorage.getItem('sidimas_settings');
            let sKop = {};
            if (sStrKop) { try { sKop = JSON.parse(sStrKop); } catch (e) { } }

            // ── INJEKSI KOP SURAT OTOMATIS (Tanpa library tambahan) ──
            if (dataObj.tanpaKop !== 'ya') {
                const isLampLandscapeKop = isLampiranBox && ((dataObj.orientasiHalaman || $('#box-lampiran select[name="orientasiHalaman"]').val()) === 'landscape');
                try { injectKopSuratOffline(zip, sKop, isLampLandscapeKop); } catch (e) { console.error("Gagal injeksi kop", e); }
            }



            // 1. Simpan seluruh input dari form-box yang sedang aktif
            const $activeBox = $('.form-box:not(.d-none)');
            $activeBox.find('input, select, textarea').each(function () {
                const name = $(this).attr('name');
                if (!name) return;
                // Jangan timpa dataTabelLampiran jika sudah terisi dari pembacaan tabel
                if (name === 'dataTabelLampiran' && dataObj.dataTabelLampiran) return;
                const type = $(this).attr('type');
                if (type === 'checkbox') {
                    dataObj[name] = $(this).is(':checked') ? 'on' : '';
                } else if (type === 'radio') {
                    if ($(this).is(':checked')) {
                        dataObj[name] = $(this).val();
                    }
                } else {
                    dataObj[name] = $(this).val();
                }
            });

            // 2. Simpan input form di luar .form-box (seperti nomor urut, tanggal, switch bulan, tembusan)
            $('#formGen').find('input, select, textarea').not('.form-box input, .form-box select, .form-box textarea').each(function () {
                if ($(this).prop('disabled')) return;
                const name = $(this).attr('name');
                if (!name) return;
                if (name === 'dataTabelLampiranGabung' && dataObj.dataTabelLampiranGabung) return;
                const type = $(this).attr('type');
                if (type === 'checkbox') {
                    if (name === 'useLampiranGabung') {
                        dataObj[name] = $(this).is(':checked') ? ($(this).val() || 'ya') : '';
                    } else {
                        dataObj[name] = $(this).is(':checked') ? 'on' : '';
                    }
                } else if (type === 'radio') {
                    if ($(this).is(':checked')) {
                        dataObj[name] = $(this).val();
                    }
                } else {
                    const val = $(this).val();
                    if (val !== undefined && val !== null && val !== '') {
                        dataObj[name] = val;
                    }
                }
            });

            // Simpan tabel kolektif SPT Pegawai jika ada
            let kolektifSpt = [];
            $('#tblSptKolektif tbody tr').each(function () {
                const row = {
                    nama: $(this).find('td:eq(0) input').val() || '',
                    nip: $(this).find('td:eq(1) input').val() || '',
                    pangkat: $(this).find('td:eq(2) input').val() || '',
                    jabatan: $(this).find('td:eq(3) input').val() || '',
                    ket: $(this).find('td:eq(4) input').val() || ''
                };
                if (row.nama || row.nip) kolektifSpt.push(row);
            });
            if (kolektifSpt.length > 0) dataObj.kolektifSptRows = JSON.stringify(kolektifSpt);

            // Simpan tabel kolektif Siswa jika ada
            let kolektifSis = [];
            $('#tblSisKolektif tbody tr').each(function () {
                const row = {
                    nama: $(this).find('td:eq(0) input').val() || '',
                    nis: $(this).find('td:eq(1) input').val() || '',
                    ttl: $(this).find('td:eq(2) input').val() || '',
                    jk: $(this).find('td:eq(3) select').val() || $(this).find('td:eq(3) input').val() || 'Laki-laki',
                    kelas: $(this).find('td:eq(4) input').val() || '',
                    ortu: $(this).find('td:eq(5) input').val() || '',
                    ket: $(this).find('td:eq(6) input').val() || ''
                };
                if (row.nama || row.nis) kolektifSis.push(row);
            });
            if (kolektifSis.length > 0) dataObj.kolektifSisRows = JSON.stringify(kolektifSis);

            // Simpan tabel kolektif Suket Pegawai jika ada
            let kolektifSuket = [];
            $('#tblSuketKolektif tbody tr').each(function () {
                const row = {
                    nama: $(this).find('td:eq(0) input').val() || '',
                    nip: $(this).find('td:eq(1) input').val() || '',
                    pangkat: $(this).find('td:eq(2) input').val() || '',
                    jabatan: $(this).find('td:eq(3) input').val() || '',
                    ket: $(this).find('td:eq(4) input').val() || ''
                };
                if (row.nama || row.nip) kolektifSuket.push(row);
            });
            if (kolektifSuket.length > 0) dataObj.kolektifSuketRows = JSON.stringify(kolektifSuket);

            if ($('#tanggalSuratFull').length) dataObj.tanggalSuratFull = $('#tanggalSuratFull').val();
            if ($('#valTglSaja').length) dataObj.tanggalSaja = $('#valTglSaja').val();
            dataObj.inpNoUrut = $('#inpNoUrut').val();
            dataObj.kodeKlasifikasi = $('#selKodeArsip').val();
            dataObj.switchBulan = $('#switchBulan').is(':checked');
            dataObj.templateId = templateName;
            dataObj.pilihJenisSurat = templateName;
            dataObj.jenisSuratNama = $('#pilihJenisSurat option:selected').text();

            // Proteksi ganda: Pastikan dataTabelLampiran selalu terisi jika tabel terisi data
            if (!dataObj.dataTabelLampiran && $('#dataTabelLampiran').val()) {
                dataObj.dataTabelLampiran = $('#dataTabelLampiran').val();
            }
            if (!dataObj.dataTabelLampiran && ($('#tblDynamicLampiran tbody tr').length > 0 || /lampiran/i.test(templateName))) {
                const tableData = readDynamicTableArray('#tblDynamicLampiran');
                if (tableData.length > 0) {
                    dataObj.dataTabelLampiran = JSON.stringify(tableData);
                    $('#dataTabelLampiran').val(dataObj.dataTabelLampiran);
                }
            }
            syncIntegratedLampiranToDataObj(dataObj);

            const doc = buildDocxFromDataObj(zip, dataObj, templateName, sKop);

            const outBlob = doc.getZip().generate({
                type: "blob",
                mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            });
            const baseName = templateName.replace(/\.docx$/i, '');
            const isLampiran = Boolean(templateName && /lampiran/i.test(templateName));
            const fileName = `Generate_${baseName}_${Date.now()}.docx`;
            const blobUrl = URL.createObjectURL(outBlob);
            setBtnLoading('#btnGen', false, 'GENERATE DOKUMEN');
            Swal.close();

            // Otomatis masukkan ke daftar Kendali Surat (status awal Draft) HANYA jika bukan Lampiran
            let createdKendali = null;
            const targetKendaliId = (typeof activeEditingKendaliId !== 'undefined' && activeEditingKendaliId)
                ? activeEditingKendaliId
                : (window.lastGeneratedKendaliId || null);
            if (!isLampiran && typeof simpanKeKendaliSurat === 'function') {
                try {
                    createdKendali = await simpanKeKendaliSurat({ dataObj, blob: outBlob, filename: fileName, existingId: targetKendaliId }, 'draft');
                    if (createdKendali && createdKendali.id && (!activeEditingKendaliId)) {
                        window.lastGeneratedKendaliId = createdKendali.id;
                    }
                } catch (eSimpan) {
                    console.error('[Kendali Surat] Gagal simpan naskah ke kendali:', eSimpan);
                }
            }

            // Segarkan tabel kendali staf dan badge di background HANYA jika bukan lampiran
            if (!isLampiran && typeof loadKendaliSuratTable === 'function') {
                loadKendaliSuratTable('staf').catch(() => {});
            }

            openFilePreviewModal({
                title: targetKendaliId ? `Pratinjau Hasil Revisi Surat: ${baseName}` : `Pratinjau Surat: ${baseName}`,
                dataUrl: blobUrl,
                blob: outBlob,
                filename: fileName,
                typeBadge: 'DOCX',
                isLampiran: isLampiran,
                archiveData: isLampiran ? null : { dataObj, blob: outBlob, filename: fileName, existingId: targetKendaliId, getKendaliRecord: () => createdKendali }
            });

            $('#hasilGenerate').addClass('hide');
        })
        .catch(err => {
            setBtnLoading('#btnGen', false, 'GENERATE DOKUMEN');
            Swal.fire('Error', err.toString(), 'error');
        });
}

/* --- FUNGSI TABEL DINAMIS UNTUK LAMPIRAN --- */
function addRowKolektif(tableId) {
    const table = document.getElementById(tableId);
    const tbody = table && table.tBodies[0];
    const firstRow = tbody && tbody.rows[0];
    if (!tbody || !firstRow) return;

    const newRow = firstRow.cloneNode(true);
    newRow.querySelectorAll('input, textarea').forEach(field => { field.value = ''; });
    newRow.querySelectorAll('select').forEach(field => { field.selectedIndex = 0; });
    tbody.appendChild(newRow);
}

function addRowKolektifSis(tableId) {
    addRowKolektif(tableId);
}

function readDynamicTableArray(tableSelector) {
    const tableData = [];
    const headers = [];
    $(`${tableSelector} thead input`).each(function () { headers.push($(this).val() || ''); });
    if (headers.length > 0) {
        tableData.push(headers);
        $(`${tableSelector} tbody tr`).each(function () {
            const row = [];
            $(this).find('input').each(function () { row.push($(this).val() || ''); });
            if (row.length > 0) tableData.push(row);
        });
    }
    return tableData;
}

function syncIntegratedLampiranToDataObj(dataObj) {
    const chk = $('#chkLampiranGabung');
    const isActive = chk.length && !chk.prop('disabled') && chk.is(':checked') && !$('#wrapLampiranGabung').hasClass('d-none');
    if (isActive) {
        dataObj.useLampiranGabung = 'ya';
        dataObj.lampiranOrientasi = $('#inLampiranOrientasi').val() || dataObj.lampiranOrientasi || 'landscape';
        dataObj.lampiranHeaderTitle = $('#inLampiranHeaderTitle').val() || dataObj.lampiranHeaderTitle || 'LAMPIRAN SURAT KEPALA SEKOLAH';
        dataObj.lampiranTentang = $('#inLampiranTentang').val() || '';
        dataObj.lampiranJudulTabel = $('#inLampiranJudulTabel').val() || '';
        const tblGabung = readDynamicTableArray('#tblLampiranGabung');
        if (tblGabung.length > 0) {
            const jsonGabung = JSON.stringify(tblGabung);
            dataObj.dataTabelLampiranGabung = jsonGabung;
            $('#dataTabelLampiranGabung').val(jsonGabung);
        }
    } else {
        delete dataObj.useLampiranGabung;
        delete dataObj.dataTabelLampiranGabung;
    }
}

function addColLampiran() {
    $('#tblDynamicLampiran thead tr').append('<th><input type="text" class="form-control form-control-sm fw-bold" placeholder="Header Baru"></th>');
    $('#tblDynamicLampiran tbody tr').each(function () {
        $(this).append('<td><input type="text" class="form-control form-control-sm"></td>');
    });
}

function addRowLampiran() {
    let cols = $('#tblDynamicLampiran thead th').length;
    let tr = '<tr>';
    let rowCount = $('#tblDynamicLampiran tbody tr').length + 1;
    for (let i = 0; i < cols; i++) {
        if (i === 0) {
            tr += `<td><input type="text" class="form-control form-control-sm text-center" value="${rowCount}"></td>`;
        } else {
            tr += '<td><input type="text" class="form-control form-control-sm"></td>';
        }
    }
    tr += '</tr>';
    $('#tblDynamicLampiran tbody').append(tr);
}

function addColLampiranGabung() {
    const newTh = '<th><input type="text" class="form-control form-control-sm fw-bold" placeholder="Header Baru"></th>';
    const lastTh = $('#tblLampiranGabung thead tr th:last');
    if (lastTh.length) lastTh.before(newTh);
    else $('#tblLampiranGabung thead tr').append(newTh);

    $('#tblLampiranGabung tbody tr').each(function () {
        const newTd = '<td><input type="text" class="form-control form-control-sm"></td>';
        const lastTd = $(this).find('td:last');
        if (lastTd.length) lastTd.before(newTd);
        else $(this).append(newTd);
    });
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

function removeLastColLampiranGabung() {
    const colCount = $('#tblLampiranGabung thead input').length;
    if (colCount <= 2) {
        if (typeof Swal !== 'undefined') Swal.fire('Info', 'Minimal harus ada 2 kolom tabel lampiran.', 'info');
        return;
    }
    $('#tblLampiranGabung thead th').has('input').last().remove();
    $('#tblLampiranGabung tbody tr').each(function () {
        $(this).find('td').has('input').last().remove();
    });
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}

function addRowLampiranGabung() {
    const cols = $('#tblLampiranGabung thead input').length;
    const rowCount = $('#tblLampiranGabung tbody tr').length + 1;
    let tr = '<tr>';
    for (let i = 0; i < cols; i++) {
        if (i === 0) {
            tr += `<td><input type="text" class="form-control form-control-sm text-center" value="${rowCount}"></td>`;
        } else {
            tr += '<td><input type="text" class="form-control form-control-sm"></td>';
        }
    }
    tr += '<td class="text-center"><button type="button" class="btn btn-sm btn-outline-danger py-0 px-1" onclick="this.closest(\'tr\').remove()" title="Hapus baris"><i class="fas fa-times"></i></button></td>';
    tr += '</tr>';
    $('#tblLampiranGabung tbody').append(tr);
    if (typeof updateLiveSuratPreview === 'function') updateLiveSuratPreview();
}


function resetGenerator() {
    if (typeof batalModeRevisiSurat === 'function') {
        batalModeRevisiSurat(false);
    }
    $('#formGen')[0].reset();
    $('#chkLampiranGabung').prop('checked', false);
    const hdrEl = document.getElementById('inLampiranHeaderTitle');
    if (hdrEl) delete hdrEl.dataset.manual;
    $('#hasilGenerate').addClass('hide');
    $('#selKodeArsip').val('').trigger('change');
    const dateNow = new Date();
    const offset = dateNow.getTimezoneOffset() * 60000;
    const today = (new Date(dateNow - offset)).toISOString().slice(0, 10);
    $('#inpTglSurat').val(today);
    gantiFormSurat();
    toggleAtasNama();
    updatePreview();
    $('html,body').animate({ scrollTop: 0 }, 500);
}


/**
 * FUNGSI LIVE PRATINJAU DOKUMEN SURAT (LEMBAR F4)
 * Menampilkan pratinjau lembaran dokumen dinas secara real-time saat pengguna mengetik data surat.
 */
let debounceLivePreviewTimer = null;
let currentLivePreviewDocxBlobUrl = null;

async function generateDocxBlob(templateName) {
    let content;
    if (typeof window.sidimas !== 'undefined' && window.sidimas.readTemplate) {
        content = await window.sidimas.readTemplate(templateName);
    } else {
        const res = await fetch('templates/' + templateName).catch(() => fetch('user-templates/' + templateName));
        if (!res.ok) throw new Error('File template ' + templateName + ' tidak ditemukan.');
        content = await res.arrayBuffer();
    }

    const zip = new PizZip(content);
    const tanpaKop = $('#inTanpaKop').is(':checked');
    const sStrKop = localStorage.getItem('sidimas_settings');
    let sKop = {};
    if (sStrKop) { try { sKop = JSON.parse(sStrKop); } catch (e) { } }

    if (!tanpaKop) {
        const isLampLandscapeKop = Boolean(templateName && /lampiran/i.test(templateName)) && ($('#box-lampiran select[name="orientasiHalaman"]').val() === 'landscape');
        try { injectKopSuratOffline(zip, sKop, isLampLandscapeKop); } catch (e) {}
    }

    const rawArray = $('#formGen').serializeArray();
    const dataObj = {};
    rawArray.forEach(item => { dataObj[item.name] = item.value; });

    if ($('#tanggalSuratFull').length) dataObj.tanggalSuratFull = $('#tanggalSuratFull').val();
    if ($('#valTglSaja').length) dataObj.tanggalSaja = $('#valTglSaja').val();

    // Pastikan data tabel dinamis terbaca untuk pratinjau live
    if (!dataObj.dataTabelLampiran && ($('#tblDynamicLampiran tbody tr').length > 0 || (templateName && /lampiran/i.test(templateName)))) {
        const tableData = readDynamicTableArray('#tblDynamicLampiran');
        if (tableData.length > 0) {
            dataObj.dataTabelLampiran = JSON.stringify(tableData);
        }
    }
    syncIntegratedLampiranToDataObj(dataObj);

    const doc = buildDocxFromDataObj(zip, dataObj, templateName, sKop);

    return doc.getZip().generate({
        type: 'blob',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
}

function updateLiveSuratPreview() {
    if (debounceLivePreviewTimer) clearTimeout(debounceLivePreviewTimer);
    const paper = $('#liveDocPaper');
    
    // Tampilkan loading hanya jika belum ada agar tidak kedip terus
    if (paper.find('#docxLiveContainer').length === 0 && paper.find('.spinner-border').length === 0) {
        paper.html('<div class="text-center mt-5 pt-5" style="color:#0d6efd"><div class="spinner-border spinner-border-sm"></div><div class="mt-2" style="font-size: 10px;">Menyesuaikan Template...</div></div>');
    }

    debounceLivePreviewTimer = setTimeout(async () => {
        try {
            const templateName = $('#pilihJenisSurat').val();
            if (!templateName) {
                paper.html('<div class="text-center mt-5 pt-5 text-muted" style="font-size: 10px;">Silakan pilih template.</div>');
                return;
            }

            if (typeof updateTanggalSurat === 'function') updateTanggalSurat();
            if (typeof updateTanggalSaja === 'function') updateTanggalSaja(false);
            if (typeof updateHariAcara === 'function') updateHariAcara();

            const blob = await generateDocxBlob(templateName);
            if (currentLivePreviewDocxBlobUrl) URL.revokeObjectURL(currentLivePreviewDocxBlobUrl);
            currentLivePreviewDocxBlobUrl = URL.createObjectURL(blob);
            
            // Siapkan wadah dengan scale CSS agar pas di mini f4 container (lebar container ~310px)
            // Kertas A4/F4 Word di docx-preview itu sekitar 816px. 310 / 816 = ~0.38
            paper.html('<div id="docxLiveContainer" style="transform: scale(0.36); transform-origin: top left; width: 816px; pointer-events: none;"></div>');
            const container = document.getElementById('docxLiveContainer');
            
            if (typeof docx !== 'undefined' && docx.renderAsync) {
                await docx.renderAsync(blob, container, null, { inWrapper: false, ignoreWidth: false, ignoreHeight: true, ignoreMargins: false });
            } else {
                paper.html('<div class="text-center mt-5 pt-5 text-danger" style="font-size: 10px;">Library docx-preview tidak dimuat.</div>');
            }
        } catch (e) {
            console.error('Live Preview Error:', e);
            paper.html('<div class="text-center mt-5 pt-5 text-danger" style="font-size: 10px;">Gagal memuat pratinjau.<br>Pastikan template Word tidak korup.</div>');
        }
    }, 800);
}

function bukaModalPratinjauF4() {
    bukaPratinjauDariTemplateDocx();
}

async function bukaPratinjauDariTemplateDocx() {
    const templateName = $('#pilihJenisSurat').val();
    if (!templateName) {
        Swal.fire('Perhatian', 'Silakan pilih jenis template surat terlebih dahulu.', 'warning');
        return;
    }

    Swal.fire({
        title: 'Membaca Template Word...',
        text: 'Menyusun dokumen dari ' + templateName + '...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        const blob = await generateDocxBlob(templateName);
        const blobUrl = URL.createObjectURL(blob);
        Swal.close();

        openFilePreviewModal({
            dataUrl: blobUrl,
            blob: blob,
            filename: templateName,
            title: 'Pratinjau Dokumen Word: ' + templateName,
            typeBadge: 'DOCX'
        });
    } catch (err) {
        Swal.close();
        console.error('Error baca template docx:', err);
        Swal.fire('Gagal', err.message || 'Terjadi kesalahan saat memproses file template Word.', 'error');
    }
}
// ==========================================

$(document).ready(function() {
    toggleAtasNama();
    $('#formGen').on('input change', function() {
        if (typeof updateLiveSuratPreview === 'function') {
            updateLiveSuratPreview();
        }
    });
});

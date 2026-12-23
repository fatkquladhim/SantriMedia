export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          actor_id: string | null
          actor_role: string | null
          created_at: string
          event_type: string
          id: string
          metadata: Json | null
          new_values: Json | null
          old_values: Json | null
          severity: string
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json | null
          new_values?: Json | null
          old_values?: Json | null
          severity?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          new_values?: Json | null
          old_values?: Json | null
          severity?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      divisi: {
        Row: {
          created_at: string
          deskripsi: string | null
          id: string
          nama: string
        }
        Insert: {
          created_at?: string
          deskripsi?: string | null
          id?: string
          nama: string
        }
        Update: {
          created_at?: string
          deskripsi?: string | null
          id?: string
          nama?: string
        }
        Relationships: []
      }
      grade_history: {
        Row: {
          catatan: string | null
          created_at: string
          grade: Database["public"]["Enums"]["grade_level"] | null
          id: string
          is_published: boolean
          periode: string
          published_at: string | null
          published_by: string | null
          skor_final: number | null
          skor_teknis: number | null
          user_id: string
        }
        Insert: {
          catatan?: string | null
          created_at?: string
          grade?: Database["public"]["Enums"]["grade_level"] | null
          id?: string
          is_published?: boolean
          periode: string
          published_at?: string | null
          published_by?: string | null
          skor_final?: number | null
          skor_teknis?: number | null
          user_id: string
        }
        Update: {
          catatan?: string | null
          created_at?: string
          grade?: Database["public"]["Enums"]["grade_level"] | null
          id?: string
          is_published?: boolean
          periode?: string
          published_at?: string | null
          published_by?: string | null
          skor_final?: number | null
          skor_teknis?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "grade_history_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grade_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      harga_sewa_alat: {
        Row: {
          alat_id: string | null
          created_at: string
          harga: number
          id: string
          jumlah: number
          kategori: Database["public"]["Enums"]["sewa_kategori"]
          nama_alat: string
          updated_at: string
        }
        Insert: {
          alat_id?: string | null
          created_at?: string
          harga?: number
          id?: string
          jumlah?: number
          kategori?: Database["public"]["Enums"]["sewa_kategori"]
          nama_alat: string
          updated_at?: string
        }
        Update: {
          alat_id?: string | null
          created_at?: string
          harga?: number
          id?: string
          jumlah?: number
          kategori?: Database["public"]["Enums"]["sewa_kategori"]
          nama_alat?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "harga_sewa_alat_alat_id_fkey"
            columns: ["alat_id"]
            isOneToOne: false
            referencedRelation: "inventaris_alat"
            referencedColumns: ["id"]
          },
        ]
      }
      inventaris_alat: {
        Row: {
          created_at: string
          gambar: string | null
          id: string
          is_available: boolean
          is_enabled: boolean
          jumlah: number
          jumlah_tersedia: number
          kategori: string
          keterangan: string | null
          kondisi: Database["public"]["Enums"]["kondisi_alat"]
          last_maintenance: string | null
          lokasi_penyimpanan: string | null
          nama: string
          next_maintenance: string | null
          serial_number: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          gambar?: string | null
          id?: string
          is_available?: boolean
          is_enabled?: boolean
          jumlah?: number
          jumlah_tersedia?: number
          kategori: string
          keterangan?: string | null
          kondisi?: Database["public"]["Enums"]["kondisi_alat"]
          last_maintenance?: string | null
          lokasi_penyimpanan?: string | null
          nama: string
          next_maintenance?: string | null
          serial_number?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          gambar?: string | null
          id?: string
          is_available?: boolean
          is_enabled?: boolean
          jumlah?: number
          jumlah_tersedia?: number
          kategori?: string
          keterangan?: string | null
          kondisi?: Database["public"]["Enums"]["kondisi_alat"]
          last_maintenance?: string | null
          lokasi_penyimpanan?: string | null
          nama?: string
          next_maintenance?: string | null
          serial_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventaris_alat_kategori_fkey"
            columns: ["kategori"]
            isOneToOne: false
            referencedRelation: "kategori_alat"
            referencedColumns: ["nama"]
          },
        ]
      }
      izin_malam: {
        Row: {
          actual_kembali: string | null
          alasan: string
          approved_by: string | null
          catatan_approval: string | null
          created_at: string
          estimasi_kembali: string
          id: string
          jam_keluar: string
          status: Database["public"]["Enums"]["izin_status"]
          tujuan: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_kembali?: string | null
          alasan: string
          approved_by?: string | null
          catatan_approval?: string | null
          created_at?: string
          estimasi_kembali: string
          id?: string
          jam_keluar: string
          status?: Database["public"]["Enums"]["izin_status"]
          tujuan?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_kembali?: string | null
          alasan?: string
          approved_by?: string | null
          catatan_approval?: string | null
          created_at?: string
          estimasi_kembali?: string
          id?: string
          jam_keluar?: string
          status?: Database["public"]["Enums"]["izin_status"]
          tujuan?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "izin_malam_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "izin_malam_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      kategori_alat: {
        Row: {
          created_at: string
          id: string
          is_enabled: boolean
          keterangan: string | null
          nama: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          keterangan?: string | null
          nama: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          keterangan?: string | null
          nama?: string
          updated_at?: string
        }
        Relationships: []
      }
      nis_counters: {
        Row: {
          last_n: number
          tahun: number
        }
        Insert: {
          last_n?: number
          tahun: number
        }
        Update: {
          last_n?: number
          tahun?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message: string
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      peminjaman_alat: {
        Row: {
          actual_kembali: string | null
          alat_id: string
          approved_by: string | null
          catatan: string | null
          created_at: string
          estimasi_kembali: string
          id: string
          status: Database["public"]["Enums"]["pinjam_status"]
          tanggal_pinjam: string
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_kembali?: string | null
          alat_id: string
          approved_by?: string | null
          catatan?: string | null
          created_at?: string
          estimasi_kembali: string
          id?: string
          status?: Database["public"]["Enums"]["pinjam_status"]
          tanggal_pinjam?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_kembali?: string | null
          alat_id?: string
          approved_by?: string | null
          catatan?: string | null
          created_at?: string
          estimasi_kembali?: string
          id?: string
          status?: Database["public"]["Enums"]["pinjam_status"]
          tanggal_pinjam?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "peminjaman_alat_alat_id_fkey"
            columns: ["alat_id"]
            isOneToOne: false
            referencedRelation: "inventaris_alat"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peminjaman_alat_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peminjaman_alat_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          alamat: string | null
          approved_at: string | null
          approved_by: string | null
          avatar_url: string | null
          base_role: Database["public"]["Enums"]["base_role"]
          bio: string | null
          created_at: string
          divisi_id: string | null
          email: string
          email_verified: boolean
          full_name: string | null
          id: string
          is_profile_complete: boolean
          no_hp: string | null
          nomor_induk: string | null
          rejection_reason: string | null
          status: Database["public"]["Enums"]["account_status"]
          status_reason: string | null
          total_poin: number
          updated_at: string
        }
        Insert: {
          alamat?: string | null
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          base_role?: Database["public"]["Enums"]["base_role"]
          bio?: string | null
          created_at?: string
          divisi_id?: string | null
          email: string
          email_verified?: boolean
          full_name?: string | null
          id: string
          is_profile_complete?: boolean
          no_hp?: string | null
          nomor_induk?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          total_poin?: number
          updated_at?: string
        }
        Update: {
          alamat?: string | null
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          base_role?: Database["public"]["Enums"]["base_role"]
          bio?: string | null
          created_at?: string
          divisi_id?: string | null
          email?: string
          email_verified?: boolean
          full_name?: string | null
          id?: string
          is_profile_complete?: boolean
          no_hp?: string | null
          nomor_induk?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          total_poin?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_divisi_id_fkey"
            columns: ["divisi_id"]
            isOneToOne: false
            referencedRelation: "divisi"
            referencedColumns: ["id"]
          },
        ]
      }
      sewa_alat: {
        Row: {
          catatan: string | null
          created_at: string
          created_by: string | null
          harga_sewa: number
          id: string
          jaminan: string | null
          jenis: Database["public"]["Enums"]["sewa_jenis"]
          kategori: Database["public"]["Enums"]["sewa_kategori"]
          nama_penyewa: string
          status: Database["public"]["Enums"]["sewa_status"]
          status_pengembalian: Database["public"]["Enums"]["return_status"]
          tanggal_pengembalian: string
          tanggal_penyewaan: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          catatan?: string | null
          created_at?: string
          created_by?: string | null
          harga_sewa?: number
          id?: string
          jaminan?: string | null
          jenis?: Database["public"]["Enums"]["sewa_jenis"]
          kategori?: Database["public"]["Enums"]["sewa_kategori"]
          nama_penyewa: string
          status?: Database["public"]["Enums"]["sewa_status"]
          status_pengembalian?: Database["public"]["Enums"]["return_status"]
          tanggal_pengembalian: string
          tanggal_penyewaan?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          catatan?: string | null
          created_at?: string
          created_by?: string | null
          harga_sewa?: number
          id?: string
          jaminan?: string | null
          jenis?: Database["public"]["Enums"]["sewa_jenis"]
          kategori?: Database["public"]["Enums"]["sewa_kategori"]
          nama_penyewa?: string
          status?: Database["public"]["Enums"]["sewa_status"]
          status_pengembalian?: Database["public"]["Enums"]["return_status"]
          tanggal_pengembalian?: string
          tanggal_penyewaan?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sewa_alat_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sewa_alat_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sewa_alat_items: {
        Row: {
          alat_id: string | null
          created_at: string
          harga_satuan: number
          id: string
          jumlah: number
          nama_alat: string
          sewa_id: string
        }
        Insert: {
          alat_id?: string | null
          created_at?: string
          harga_satuan?: number
          id?: string
          jumlah?: number
          nama_alat: string
          sewa_id: string
        }
        Update: {
          alat_id?: string | null
          created_at?: string
          harga_satuan?: number
          id?: string
          jumlah?: number
          nama_alat?: string
          sewa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sewa_alat_items_alat_id_fkey"
            columns: ["alat_id"]
            isOneToOne: false
            referencedRelation: "inventaris_alat"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sewa_alat_items_sewa_id_fkey"
            columns: ["sewa_id"]
            isOneToOne: false
            referencedRelation: "sewa_alat"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_alat_kas: {
        Row: {
          arah: string | null
          created_at: string
          created_by: string | null
          id: string
          jumlah: number
          keterangan: string
          occurred_at: string
          sewa_id: string | null
          sumber: string
        }
        Insert: {
          arah?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          jumlah: number
          keterangan: string
          occurred_at?: string
          sewa_id?: string | null
          sumber: string
        }
        Update: {
          arah?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          jumlah?: number
          keterangan?: string
          occurred_at?: string
          sewa_id?: string | null
          sumber?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_alat_kas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_alat_profil: {
        Row: {
          id: string
          logo_url: string | null
          nama_staff: string
          sejak: string
          uang_alat: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: string
          logo_url?: string | null
          nama_staff?: string
          sejak?: string
          uang_alat?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          logo_url?: string | null
          nama_staff?: string
          sejak?: string
          uang_alat?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_alat_profil_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      task_comments: {
        Row: {
          attachment_archived: boolean
          attachment_file_id: string | null
          attachment_name: string | null
          attachment_storage_path: string | null
          attachment_url: string | null
          attachment_version: number | null
          author_id: string | null
          author_name: string
          body: string
          comment_type: string
          created_at: string
          id: string
          task_id: string
        }
        Insert: {
          attachment_archived?: boolean
          attachment_file_id?: string | null
          attachment_name?: string | null
          attachment_url?: string | null
          attachment_version?: number | null
          author_id?: string | null
          author_name: string
          body: string
          comment_type?: string
          created_at?: string
          id?: string
          task_id: string
        }
        Update: {
          attachment_archived?: boolean
          attachment_file_id?: string | null
          attachment_name?: string | null
          attachment_url?: string | null
          attachment_version?: number | null
          author_id?: string | null
          author_name?: string
          body?: string
          comment_type?: string
          created_at?: string
          id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_name: string | null
          assigned_to: string | null
          awarded_points: number | null
          completed_at: string | null
          created_at: string
          created_by: string
          deadline: string | null
          deskripsi: string | null
          divisi_id: string | null
          evidence_file_id: string | null
          evidence_mime_type: string | null
          evidence_note: string | null
          evidence_type: string | null
          evidence_url: string | null
          evidence_version: number
          id: string
          judul: string
          poin: number
          point_note: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          scheduled_at: string | null
          show_in_portfolio: boolean
          social_media_platform: string | null
          social_media_published_at: string | null
          social_media_published_by: string | null
          social_media_scheduled_at: string | null
          social_media_status: string
          social_media_url: string | null
          status: Database["public"]["Enums"]["task_status"]
          updated_at: string
        }
        Insert: {
          assigned_name?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          deadline?: string | null
          deskripsi?: string | null
          divisi_id?: string | null
          evidence_file_id?: string | null
          evidence_mime_type?: string | null
          evidence_note?: string | null
          evidence_type?: string | null
          evidence_url?: string | null
          evidence_version?: number
          id?: string
          judul: string
          poin?: number
          priority?: Database["public"]["Enums"]["task_priority"]
          scheduled_at?: string | null
          show_in_portfolio?: boolean
          status?: Database["public"]["Enums"]["task_status"]
          updated_at?: string
        }
        Update: {
          assigned_name?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          deadline?: string | null
          deskripsi?: string | null
          divisi_id?: string | null
          evidence_file_id?: string | null
          evidence_mime_type?: string | null
          evidence_note?: string | null
          evidence_type?: string | null
          evidence_url?: string | null
          evidence_version?: number
          id?: string
          judul?: string
          poin?: number
          priority?: Database["public"]["Enums"]["task_priority"]
          scheduled_at?: string | null
          show_in_portfolio?: boolean
          status?: Database["public"]["Enums"]["task_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_divisi_id_fkey"
            columns: ["divisi_id"]
            isOneToOne: false
            referencedRelation: "divisi"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          granted_at: string
          granted_by: string | null
          id: string
          permission: Database["public"]["Enums"]["dynamic_permission"]
          target_id: string | null
          user_id: string
        }
        Insert: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          permission: Database["public"]["Enums"]["dynamic_permission"]
          target_id?: string | null
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          permission?: Database["public"]["Enums"]["dynamic_permission"]
          target_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      alat_stock_report: {
        Args: never
        Returns: {
          alat_id: string
          hold_peminjaman: number
          hold_penyewaan: number
          is_enabled: boolean
          jumlah: number
          kategori: string
          nama: string
          selisih: number
          tersedia_seharusnya: number
          tersedia_tersimpan: number
        }[]
      }
      alat_units_held: { Args: { p_alat_id: string }; Returns: number }
      approve_registration: {
        Args: { p_admin_id: string; p_user_id: string }
        Returns: {
          email: string
          full_name: string
          nomor_induk: string
          user_id: string
        }[]
      }
      complete_task_and_credit_points: {
        Args: { p_task_id: string }
        Returns: {
          assignee_id: string
          awarded_points: number
          finished_at: string
          task_id: string
          task_status: Database["public"]["Enums"]["task_status"]
          task_title: string
          task_updated_at: string
        }[]
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      generate_nis: { Args: never; Returns: string }
      has_permission: { Args: { p_required: string }; Returns: boolean }
      increment_user_points: {
        Args: { p_points: number; p_user_id: string }
        Returns: number
      }
      is_admin: { Args: never; Returns: boolean }
      kas_balance: { Args: never; Returns: number }
      kas_insert: {
        Args: {
          p_actor_id?: string
          p_jumlah: number
          p_keterangan: string
          p_occurred_at?: string
          p_sewa_id?: string
          p_sumber?: string
        }
        Returns: Json
      }
      kas_reconcile: { Args: never; Returns: Json }
      kas_record_sewa_payment: {
        Args: {
          p_actor_id?: string
          p_jumlah: number
          p_keterangan?: string
          p_occurred_at?: string
          p_sewa_id: string
        }
        Returns: Json
      }
      kas_sewa_paid: { Args: { p_sewa_id: string }; Returns: number }
      mark_overdue_peminjaman: { Args: never; Returns: number }
      recalc_alat_stock: { Args: { p_alat_ids: string[] }; Returns: Json }
      recalc_all_alat_stock: { Args: never; Returns: Json }
      reject_registration: {
        Args: { p_admin_id: string; p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      reserve_alat_stock: {
        Args: { p_alasan?: string; p_alat_id: string; p_jumlah: number }
        Returns: Json
      }
      sewa_create: { Args: { p_header: Json; p_items: Json }; Returns: Json }
      sewa_replace_items: {
        Args: { p_harga_sewa?: number; p_items: Json; p_sewa_id: string }
        Returns: Json
      }
      sewa_write_items: {
        Args: { p_items: Json; p_sewa_id: string }
        Returns: number
      }
      transition_peminjaman_alat: {
        Args: {
          p_action: string
          p_actor_id?: string
          p_catatan?: string
          p_peminjaman_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      account_status: "pending" | "active" | "rejected" | "inactive" | "banned"
      base_role: "admin" | "user"
      dynamic_permission:
        | "ketua_divisi"
        | "staf_kantor"
        | "staf_alat"
        | "sdm"
        | "staf_sosmed"
      grade_level: "A" | "B" | "C" | "D"
      izin_status: "pending" | "approved" | "rejected"
      kondisi_alat:
        | "baik"
        | "rusak_ringan"
        | "rusak_berat"
        | "maintenance"
        | "hilang"
      pinjam_status:
        | "pending"
        | "approved"
        | "terlambat"
        | "rejected"
        | "dikembalikan"
      return_status: "Belum Mengembalikan" | "Sudah Mengembalikan"
      sewa_jenis: "Penyewaan" | "Peminjaman"
      sewa_kategori: "Umum" | "Paket Santri"
      sewa_status: "Lunas" | "Belum Lunas" | "Terlambat"
      task_priority: "low" | "medium" | "high" | "urgent"
      task_status: "todo" | "in_progress" | "review" | "done" | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_status: ["pending", "active", "rejected", "inactive", "banned"],
      base_role: ["admin", "user"],
      dynamic_permission: ["ketua_divisi", "staf_kantor", "staf_alat", "sdm", "staf_sosmed"],
      grade_level: ["A", "B", "C", "D"],
      izin_status: ["pending", "approved", "rejected"],
      kondisi_alat: [
        "baik",
        "rusak_ringan",
        "rusak_berat",
        "maintenance",
        "hilang",
      ],
      pinjam_status: [
        "pending",
        "approved",
        "terlambat",
        "rejected",
        "dikembalikan",
      ],
      return_status: ["Belum Mengembalikan", "Sudah Mengembalikan"],
      sewa_jenis: ["Penyewaan", "Peminjaman"],
      sewa_kategori: ["Umum", "Paket Santri"],
      sewa_status: ["Lunas", "Belum Lunas", "Terlambat"],
      task_priority: ["low", "medium", "high", "urgent"],
      task_status: ["todo", "in_progress", "review", "done", "cancelled"],
    },
  },
} as const

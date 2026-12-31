
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "approval_chains": {
                  Row: {
                    "created_at": string,"id": string,"is_default": boolean,"name": string,"steps": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_default"?: boolean,"name": string,"steps"?: NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_default"?: boolean,"name"?: string,"steps"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"approvals": {
                  Row: {
                    "acted_at": string | null,"acted_by": string | null,"acted_by_name": string | null,"comment": string,"document_id": string,"id": string,"name": string,"override": boolean,"position": number,"profile_id": string | null,"role": Database["public"]['Enums']["app_role"] | null,"round": number,"scope": string,"status": Database["public"]['Enums']["approval_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "acted_at"?: string | null,"acted_by"?: string | null,"acted_by_name"?: string | null,"comment"?: string,"document_id": string,"id"?: string,"name": string,"override"?: boolean,"position": number,"profile_id"?: string | null,"role"?: Database["public"]['Enums']["app_role"] | null,"round": number,"scope"?: string,"status"?: Database["public"]['Enums']["approval_status"]
                  }
                  Update: {
                    "acted_at"?: string | null,"acted_by"?: string | null,"acted_by_name"?: string | null,"comment"?: string,"document_id"?: string,"id"?: string,"name"?: string,"override"?: boolean,"position"?: number,"profile_id"?: string | null,"role"?: Database["public"]['Enums']["app_role"] | null,"round"?: number,"scope"?: string,"status"?: Database["public"]['Enums']["approval_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "approvals_acted_by_fkey"
      columns: ["acted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approvals_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approvals_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assets": {
                  Row: {
                    "archived": boolean,"bucket": string,"club_id": string | null,"created_at": string,"created_by": string | null,"department_id": string | null,"height": number,"id": string,"kind": Database["public"]['Enums']["asset_kind"],"name": string,"path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"bucket": string,"club_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"height": number,"id"?: string,"kind": Database["public"]['Enums']["asset_kind"],"name": string,"path": string,"width": number
                  }
                  Update: {
                    "archived"?: boolean,"bucket"?: string,"club_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"height"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["asset_kind"],"name"?: string,"path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance": {
                  Row: {
                    "created_at": string,"day": string,"event_id": string,"id": string,"name": string,"pass": string | null,"roll": string,"section": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day"?: string,"event_id": string,"id"?: string,"name": string,"pass"?: string | null,"roll": string,"section"?: string
                  }
                  Update: {
                    "created_at"?: string,"day"?: string,"event_id"?: string,"id"?: string,"name"?: string,"pass"?: string | null,"roll"?: string,"section"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_designs": {
                  Row: {
                    "created_at": string,"height": number,"id": string,"items": NonNullable<Json>,"name": string,"owner_id": string,"path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"height": number,"id"?: string,"items"?: NonNullable<Json>,"name": string,"owner_id": string,"path": string,"width": number
                  }
                  Update: {
                    "created_at"?: string,"height"?: number,"id"?: string,"items"?: NonNullable<Json>,"name"?: string,"owner_id"?: string,"path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_designs_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"certificates": {
                  Row: {
                    "award": string,"club_name": string,"code": string,"created_at": string,"ends_on": string | null,"event_id": string | null,"event_name": string,"given_by": string,"given_post": string,"id": string,"kind": string,"name": string,"owner_id": string | null,"roll": string,"starts_on": string,"taken_back": boolean,"venue": string
                  }
                  ComputedFields: never
                  Insert: {
                    "award"?: string,"club_name": string,"code"?: string,"created_at"?: string,"ends_on"?: string | null,"event_id"?: string | null,"event_name": string,"given_by": string,"given_post": string,"id"?: string,"kind": string,"name": string,"owner_id"?: string | null,"roll"?: string,"starts_on": string,"taken_back"?: boolean,"venue": string
                  }
                  Update: {
                    "award"?: string,"club_name"?: string,"code"?: string,"created_at"?: string,"ends_on"?: string | null,"event_id"?: string | null,"event_name"?: string,"given_by"?: string,"given_post"?: string,"id"?: string,"kind"?: string,"name"?: string,"owner_id"?: string | null,"roll"?: string,"starts_on"?: string,"taken_back"?: boolean,"venue"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"clubs": {
                  Row: {
                    "code": string,"created_at": string,"department_id": string | null,"id": string,"logo_asset_id": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"department_id"?: string | null,"id"?: string,"logo_asset_id"?: string | null,"name": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"department_id"?: string | null,"id"?: string,"logo_asset_id"?: string | null,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clubs_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clubs_logo_asset_id_fkey"
      columns: ["logo_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"logo_asset_id": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"logo_asset_id"?: string | null,"name": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"logo_asset_id"?: string | null,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_logo_asset_id_fkey"
      columns: ["logo_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    }
                  ]
                },"document_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_name": string,"at": string,"detail": string,"document_id": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_name"?: string,"at"?: string,"detail"?: string,"document_id": string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_name"?: string,"at"?: string,"detail"?: string,"document_id"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_events_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"document_files": {
                  Row: {
                    "created_at": string,"document_id": string,"height": number,"id": string,"path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_id": string,"height": number,"id"?: string,"path": string,"width": number
                  }
                  Update: {
                    "created_at"?: string,"document_id"?: string,"height"?: number,"id"?: string,"path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_files_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"document_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"created_by_name": string,"document_id": string,"id": string,"label": string,"snapshot": NonNullable<Json>,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"created_by_name"?: string,"document_id": string,"id"?: string,"label"?: string,"snapshot": NonNullable<Json>,"version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"created_by_name"?: string,"document_id"?: string,"id"?: string,"label"?: string,"snapshot"?: NonNullable<Json>,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_versions_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "approved_at": string | null,"category": Database["public"]['Enums']["doc_category"],"chain_id": string | null,"club_id": string | null,"club2_id": string | null,"content": NonNullable<Json>,"context": NonNullable<Json>,"copies": Json | null,"created_at": string,"department_id": string | null,"doc_date": string,"event_id": string | null,"field_values": NonNullable<Json>,"fields": NonNullable<Json>,"id": string,"issued_at": string | null,"layout": NonNullable<Json>,"letterhead_id": string | null,"needs_recipient": boolean,"owner_id": string,"paper": string | null,"plain_text": string,"recipient_id": string | null,"recipient_to": string,"ref_no": string | null,"round": number,"status": Database["public"]['Enums']["doc_status"],"submitted_at": string | null,"template_id": string | null,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"category": Database["public"]['Enums']["doc_category"],"chain_id"?: string | null,"club_id"?: string | null,"club2_id"?: string | null,"content": NonNullable<Json>,"context"?: NonNullable<Json>,"copies"?: Json | null,"created_at"?: string,"department_id"?: string | null,"doc_date"?: string,"event_id"?: string | null,"field_values"?: NonNullable<Json>,"fields"?: NonNullable<Json>,"id"?: string,"issued_at"?: string | null,"layout"?: NonNullable<Json>,"letterhead_id"?: string | null,"needs_recipient"?: boolean,"owner_id": string,"paper"?: string | null,"plain_text"?: string,"recipient_id"?: string | null,"recipient_to"?: string,"ref_no"?: string | null,"round"?: number,"status"?: Database["public"]['Enums']["doc_status"],"submitted_at"?: string | null,"template_id"?: string | null,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"category"?: Database["public"]['Enums']["doc_category"],"chain_id"?: string | null,"club_id"?: string | null,"club2_id"?: string | null,"content"?: NonNullable<Json>,"context"?: NonNullable<Json>,"copies"?: Json | null,"created_at"?: string,"department_id"?: string | null,"doc_date"?: string,"event_id"?: string | null,"field_values"?: NonNullable<Json>,"fields"?: NonNullable<Json>,"id"?: string,"issued_at"?: string | null,"layout"?: NonNullable<Json>,"letterhead_id"?: string | null,"needs_recipient"?: boolean,"owner_id"?: string,"paper"?: string | null,"plain_text"?: string,"recipient_id"?: string | null,"recipient_to"?: string,"ref_no"?: string | null,"round"?: number,"status"?: Database["public"]['Enums']["doc_status"],"submitted_at"?: string | null,"template_id"?: string | null,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_chain_id_fkey"
      columns: ["chain_id"]
isOneToOne: false
      referencedRelation: "approval_chains"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_club2_id_fkey"
      columns: ["club2_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_letterhead_id_fkey"
      columns: ["letterhead_id"]
isOneToOne: false
      referencedRelation: "letterheads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    }
                  ]
                },"event_doors": {
                  Row: {
                    "code": string,"event_id": string,"open_until": string,"secret": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"event_id": string,"open_until": string,"secret"?: string
                  }
                  Update: {
                    "code"?: string,"event_id"?: string,"open_until"?: string,"secret"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_doors_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "about": string,"attended": number | null,"budget": NonNullable<Json>,"club_id": string | null,"created_at": string,"design_id": string | null,"end_time": string,"ends_on": string | null,"id": string,"name": string,"needs": string,"no_report": boolean,"on_calendar": boolean,"owner_id": string,"participants": string,"people": number | null,"purpose": string,"signers": NonNullable<Json>,"speaker": string,"speaker_post": string,"spent": number | null,"start_time": string,"starts_on": string | null,"students": NonNullable<Json>,"updated_at": string,"venue": string
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string,"attended"?: number | null,"budget"?: NonNullable<Json>,"club_id"?: string | null,"created_at"?: string,"design_id"?: string | null,"end_time"?: string,"ends_on"?: string | null,"id"?: string,"name": string,"needs"?: string,"no_report"?: boolean,"on_calendar"?: boolean,"owner_id"?: string,"participants"?: string,"people"?: number | null,"purpose"?: string,"signers"?: NonNullable<Json>,"speaker"?: string,"speaker_post"?: string,"spent"?: number | null,"start_time"?: string,"starts_on"?: string | null,"students"?: NonNullable<Json>,"updated_at"?: string,"venue"?: string
                  }
                  Update: {
                    "about"?: string,"attended"?: number | null,"budget"?: NonNullable<Json>,"club_id"?: string | null,"created_at"?: string,"design_id"?: string | null,"end_time"?: string,"ends_on"?: string | null,"id"?: string,"name"?: string,"needs"?: string,"no_report"?: boolean,"on_calendar"?: boolean,"owner_id"?: string,"participants"?: string,"people"?: number | null,"purpose"?: string,"signers"?: NonNullable<Json>,"speaker"?: string,"speaker_post"?: string,"spent"?: number | null,"start_time"?: string,"starts_on"?: string | null,"students"?: NonNullable<Json>,"updated_at"?: string,"venue"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_design_id_fkey"
      columns: ["design_id"]
isOneToOne: false
      referencedRelation: "certificate_designs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institution": {
                  Row: {
                    "address": string,"city": string,"email": string,"email_signup": boolean,"id": boolean,"letterhead_asset_id": string | null,"logo_asset_id": string | null,"name": string,"open_signup": boolean,"phone": string,"ref_format": string,"short_name": string,"updated_at": string,"website": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"city"?: string,"email"?: string,"email_signup"?: boolean,"id"?: boolean,"letterhead_asset_id"?: string | null,"logo_asset_id"?: string | null,"name"?: string,"open_signup"?: boolean,"phone"?: string,"ref_format"?: string,"short_name"?: string,"updated_at"?: string,"website"?: string
                  }
                  Update: {
                    "address"?: string,"city"?: string,"email"?: string,"email_signup"?: boolean,"id"?: boolean,"letterhead_asset_id"?: string | null,"logo_asset_id"?: string | null,"name"?: string,"open_signup"?: boolean,"phone"?: string,"ref_format"?: string,"short_name"?: string,"updated_at"?: string,"website"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "institution_letterhead_asset_id_fkey"
      columns: ["letterhead_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institution_logo_asset_id_fkey"
      columns: ["logo_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    }
                  ]
                },"letterheads": {
                  Row: {
                    "club_id": string | null,"created_at": string,"department_id": string | null,"id": string,"is_default": boolean,"layout": NonNullable<Json>,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"id"?: string,"is_default"?: boolean,"layout"?: NonNullable<Json>,"name": string
                  }
                  Update: {
                    "club_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"id"?: string,"is_default"?: boolean,"layout"?: NonNullable<Json>,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "letterheads_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "letterheads_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    }
                  ]
                },"memories": {
                  Row: {
                    "created_at": string,"fact": string,"id": string,"names": (string)[],"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fact": string,"id"?: string,"names"?: (string)[],"profile_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"fact"?: string,"id"?: string,"names"?: (string)[],"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memories_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"people": {
                  Row: {
                    "active": boolean,"category": Database["public"]['Enums']["person_category"],"club_id": string | null,"created_at": string,"department_id": string | null,"designation": string,"email": string,"id": string,"name": string,"phone": string,"photo_asset_id": string | null,"profile_id": string | null,"signature_asset_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category": Database["public"]['Enums']["person_category"],"club_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"designation": string,"email"?: string,"id"?: string,"name": string,"phone"?: string,"photo_asset_id"?: string | null,"profile_id"?: string | null,"signature_asset_id"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"category"?: Database["public"]['Enums']["person_category"],"club_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"designation"?: string,"email"?: string,"id"?: string,"name"?: string,"phone"?: string,"photo_asset_id"?: string | null,"profile_id"?: string | null,"signature_asset_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "people_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "people_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "people_photo_asset_id_fkey"
      columns: ["photo_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "people_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "people_signature_asset_id_fkey"
      columns: ["signature_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active": boolean,"club_id": string | null,"created_at": string,"department_id": string | null,"designation": string,"email": string,"full_name": string,"id": string,"mail_alerts": boolean,"phone": string,"role": Database["public"]['Enums']["app_role"],"roll_no": string,"signature_asset_id": string | null,"told_at": string | null,"welcomed": boolean,"year_section": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"club_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"designation"?: string,"email": string,"full_name"?: string,"id": string,"mail_alerts"?: boolean,"phone"?: string,"role"?: Database["public"]['Enums']["app_role"],"roll_no"?: string,"signature_asset_id"?: string | null,"told_at"?: string | null,"welcomed"?: boolean,"year_section"?: string
                  }
                  Update: {
                    "active"?: boolean,"club_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"designation"?: string,"email"?: string,"full_name"?: string,"id"?: string,"mail_alerts"?: boolean,"phone"?: string,"role"?: Database["public"]['Enums']["app_role"],"roll_no"?: string,"signature_asset_id"?: string | null,"told_at"?: string | null,"welcomed"?: boolean,"year_section"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_signature_asset_id_fkey"
      columns: ["signature_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    }
                  ]
                },"proof_links": {
                  Row: {
                    "document_id": string,"expires_at": string,"key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "document_id": string,"expires_at"?: string,"key"?: string
                  }
                  Update: {
                    "document_id"?: string,"expires_at"?: string,"key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "proof_links_document_id_fkey"
      columns: ["document_id"]
isOneToOne: true
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"signed_copies": {
                  Row: {
                    "added_by": string | null,"added_by_name": string,"created_at": string,"document_id": string,"id": string,"name": string,"path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"added_by_name"?: string,"created_at"?: string,"document_id": string,"id"?: string,"name": string,"path": string
                  }
                  Update: {
                    "added_by"?: string | null,"added_by_name"?: string,"created_at"?: string,"document_id"?: string,"id"?: string,"name"?: string,"path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "signed_copies_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "signed_copies_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"templates": {
                  Row: {
                    "allowed_roles": (Database["public"]['Enums']["app_role"])[],"archived": boolean,"category": Database["public"]['Enums']["doc_category"],"chain_id": string | null,"club_id": string | null,"collection": Database["public"]['Enums']["template_collection"],"content": NonNullable<Json>,"created_at": string,"created_by": string | null,"department_id": string | null,"description": string,"fields": NonNullable<Json>,"id": string,"layout": NonNullable<Json>,"letterhead_id": string | null,"name": string,"needs_recipient": boolean,"paper": string | null,"pinned": number | null,"slug": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed_roles"?: (Database["public"]['Enums']["app_role"])[],"archived"?: boolean,"category": Database["public"]['Enums']["doc_category"],"chain_id"?: string | null,"club_id"?: string | null,"collection": Database["public"]['Enums']["template_collection"],"content": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"description"?: string,"fields"?: NonNullable<Json>,"id"?: string,"layout"?: NonNullable<Json>,"letterhead_id"?: string | null,"name": string,"needs_recipient"?: boolean,"paper"?: string | null,"pinned"?: number | null,"slug"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "allowed_roles"?: (Database["public"]['Enums']["app_role"])[],"archived"?: boolean,"category"?: Database["public"]['Enums']["doc_category"],"chain_id"?: string | null,"club_id"?: string | null,"collection"?: Database["public"]['Enums']["template_collection"],"content"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"description"?: string,"fields"?: NonNullable<Json>,"id"?: string,"layout"?: NonNullable<Json>,"letterhead_id"?: string | null,"name"?: string,"needs_recipient"?: boolean,"paper"?: string | null,"pinned"?: number | null,"slug"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "templates_chain_id_fkey"
      columns: ["chain_id"]
isOneToOne: false
      referencedRelation: "approval_chains"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "templates_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "templates_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "templates_letterhead_id_fkey"
      columns: ["letterhead_id"]
isOneToOne: false
      referencedRelation: "letterheads"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "calendar_between":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "club": string,"end_time": string,"ends_on": string,"id": string,"mine": boolean,"name": string,"start_time": string,"starts_on": string,"venue": string,"written_by": string
            }[]
                           },
"complete_profile":
{ Args: { "p_department_id": string,"p_designation": string,"p_full_name": string,"p_phone": string,"p_roll_no": string,"p_year_section": string }; Returns: undefined
                           },
"decide_document":
{ Args: { "p_approve": boolean,"p_comment"?: string,"p_document": string }; Returns: undefined
                           },
"document_abilities":
{ Args: { "p_document": string }; Returns: Json
                           },
"events_between":
{ Args: { "p_club": string,"p_from": string,"p_to": string }; Returns: {
              "attended": number,"certificates": number,"ends_on": string,"id": string,"mine": boolean,"name": string,"people": number,"planned": number,"speaker": string,"spent": number,"starts_on": string,"venue": string,"written_by": string
            }[]
                           },
"everyone":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,"drafts": number,"email": string,"full_name": string,"hidden": number,"id": string,"last_at": string,"letters": number,"role": Database["public"]['Enums']["app_role"]
            }[]
                           },
"expect_account":
{ Args: { "p_email": string }; Returns: undefined
                           },
"give_certificates":
{ Args: { "p_award": string,"p_event": string,"p_kind": string,"p_people": Json }; Returns: number
                           },
"hand_over_club":
{ Args: { "p_club": string,"p_from": string,"p_to": string }; Returns: number
                           },
"issue_document":
{ Args: { "p_document": string }; Returns: string
                           },
"my_reviews":
{ Args: Record<PropertyKey, never>; Returns: {
              "approved_at": string | null,
"category": Database["public"]['Enums']["doc_category"],
"chain_id": string | null,
"club_id": string | null,
"club2_id": string | null,
"content": NonNullable<Json>,
"context": NonNullable<Json>,
"copies": Json | null,
"created_at": string,
"department_id": string | null,
"doc_date": string,
"event_id": string | null,
"field_values": NonNullable<Json>,
"fields": NonNullable<Json>,
"id": string,
"issued_at": string | null,
"layout": NonNullable<Json>,
"letterhead_id": string | null,
"needs_recipient": boolean,
"owner_id": string,
"paper": string | null,
"plain_text": string,
"recipient_id": string | null,
"recipient_to": string,
"ref_no": string | null,
"round": number,
"status": Database["public"]['Enums']["doc_status"],
"submitted_at": string | null,
"template_id": string | null,
"title": string,
"updated_at": string,
"version": number
            }[]
                          SetofOptions: {
        from: "*"
        to: "documents"
        isOneToOne: false
        isSetofReturn: true
      } },
"restore_version":
{ Args: { "p_document": string,"p_version": number }; Returns: undefined
                           },
"save_version":
{ Args: { "p_document": string,"p_label"?: string }; Returns: number
                           },
"set_mail_alerts":
{ Args: { "p_on": boolean }; Returns: undefined
                           },
"set_profile_access":
{ Args: { "p_active": boolean,"p_club_id": string,"p_department_id": string,"p_id": string,"p_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"start_review":
{ Args: { "p_document": string }; Returns: undefined
                           },
"submit_document":
{ Args: { "p_document": string }; Returns: undefined
                           },
"take_ai_turn":
{ Args: { "p_daily_limit": number }; Returns: boolean
                           },
"told_about_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"waiting_on":
{ Args: { "p_document": string }; Returns: {
              "email": string,"full_name": string
            }[]
                           },
"withdraw_document":
{ Args: { "p_document": string }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "super_admin"|"management"|"hod"|"faculty"|"club_head"|"student"|"member","approval_status": "pending"|"approved"|"rejected"|"skipped"|"withdrawn","asset_kind": "letterhead"|"college_logo"|"department_logo"|"club_logo"|"accreditation"|"partner"|"photo"|"signature","doc_category": "leave"|"permission"|"on_duty"|"bonafide"|"event_proposal"|"club"|"sponsorship"|"circular"|"event_report"|"certificate"|"administrative","doc_status": "draft"|"submitted"|"under_review"|"approved"|"rejected"|"issued","person_category": "chairman"|"vice_chairman"|"secretary"|"director"|"principal"|"dean"|"hod"|"faculty_coordinator"|"administrative_officer"|"club_head"|"student_representative","template_collection": "letterhead"|"department"|"club"|"student"|"event"|"faculty"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["super_admin", "management", "hod", "faculty", "club_head", "student", "member"],"approval_status": ["pending", "approved", "rejected", "skipped", "withdrawn"],"asset_kind": ["letterhead", "college_logo", "department_logo", "club_logo", "accreditation", "partner", "photo", "signature"],"doc_category": ["leave", "permission", "on_duty", "bonafide", "event_proposal", "club", "sponsorship", "circular", "event_report", "certificate", "administrative"],"doc_status": ["draft", "submitted", "under_review", "approved", "rejected", "issued"],"person_category": ["chairman", "vice_chairman", "secretary", "director", "principal", "dean", "hod", "faculty_coordinator", "administrative_officer", "club_head", "student_representative"],"template_collection": ["letterhead", "department", "club", "student", "event", "faculty"]
          }
        }
} as const


export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"details": NonNullable<Json>,"id": number,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"details": NonNullable<Json>,"id"?: never,"school_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"details"?: NonNullable<Json>,"id"?: never,"school_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"class_members": {
                  Row: {
                    "class_id": string,"role": string,"school_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"role": string,"school_id": string,"user_id": string
                  }
                  Update: {
                    "class_id"?: string,"role"?: string,"school_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_members_school_id_class_id_fkey"
      columns: ["school_id","class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["school_id","id"]
    },{
      foreignKeyName: "class_members_school_id_user_id_fkey"
      columns: ["school_id","user_id"]
isOneToOne: false
      referencedRelation: "school_members"
      referencedColumns: ["school_id","user_id"]
    }
                  ]
                },"classes": {
                  Row: {
                    "archived_at": string | null,"id": string,"name": string,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"id"?: string,"name": string,"school_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"id"?: string,"name"?: string,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "classes_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"grade_items": {
                  Row: {
                    "class_id": string,"id": string,"kind": string,"name": string,"parent_id": string | null,"position": number,"total_score": number | null,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"id"?: string,"kind": string,"name": string,"parent_id"?: string | null,"position"?: number,"total_score"?: number | null,"weight"?: number
                  }
                  Update: {
                    "class_id"?: string,"id"?: string,"kind"?: string,"name"?: string,"parent_id"?: string | null,"position"?: number,"total_score"?: number | null,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "grade_items_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grade_items_class_id_parent_id_fkey"
      columns: ["class_id","parent_id"]
isOneToOne: false
      referencedRelation: "grade_items"
      referencedColumns: ["class_id","id"]
    }
                  ]
                },"grades": {
                  Row: {
                    "class_id": string,"grade_item_id": string,"score": number | null,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"grade_item_id": string,"score"?: number | null,"student_id": string
                  }
                  Update: {
                    "class_id"?: string,"grade_item_id"?: string,"score"?: number | null,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "grades_class_id_grade_item_id_fkey"
      columns: ["class_id","grade_item_id"]
isOneToOne: false
      referencedRelation: "grade_items"
      referencedColumns: ["class_id","id"]
    },{
      foreignKeyName: "grades_class_id_student_id_fkey"
      columns: ["class_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["class_id","id"]
    }
                  ]
                },"school_invites": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"role": string,"school_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"role": string,"school_id": string,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"role"?: string,"school_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "school_invites_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"school_members": {
                  Row: {
                    "role": string,"school_id": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "role": string,"school_id": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "role"?: string,"school_id"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "school_members_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"schools": {
                  Row: {
                    "id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string
                  }
                  Update: {
                    "id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"students": {
                  Row: {
                    "class_id": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"id"?: string,"name": string
                  }
                  Update: {
                    "class_id"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invite":
{ Args: { "p_token": string }; Returns: string
                           },
"create_class":
{ Args: { "p_name": string,"p_school_id": string }; Returns: string
                           },
"create_invite":
{ Args: { "p_email": string,"p_role": string,"p_school_id": string }; Returns: string
                           },
"list_members":
{ Args: { "p_school_id": string }; Returns: {
              "email": string,"role": string,"status": string,"user_id": string
            }[]
                           },
"move_grade_item":
{ Args: { "p_item_id": string,"p_parent_id": string,"p_position": number }; Returns: undefined
                           },
"remove_member":
{ Args: { "p_school_id": string,"p_user_id": string }; Returns: undefined
                           },
"revoke_invite":
{ Args: { "p_invite_id": string }; Returns: undefined
                           },
"set_member":
{ Args: { "p_role": string,"p_school_id": string,"p_status": string,"p_user_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const

// Generated from local migrations with npm run db:types. Do not edit by hand.
export type Json = string | number | boolean | null | {
    [key: string]: Json | undefined;
} | Json[];
export type Database = {
    "public": {
        Tables: {
            "catalog_cache": {
                Row: {
                    "cache_key": string;
                    "created_at": string;
                    "expires_at": string;
                    "language": string;
                    "payload": NonNullable<Json>;
                    "provider": string;
                };
                ComputedFields: never;
                Insert: {
                    "cache_key": string;
                    "created_at"?: string;
                    "expires_at": string;
                    "language"?: string;
                    "payload": NonNullable<Json>;
                    "provider": string;
                };
                Update: {
                    "cache_key"?: string;
                    "created_at"?: string;
                    "expires_at"?: string;
                    "language"?: string;
                    "payload"?: NonNullable<Json>;
                    "provider"?: string;
                };
                Relationships: [
                ];
            };
            "collection_states": {
                Row: {
                    "created_at": string;
                    "in_watchlist": boolean;
                    "is_following": boolean;
                    "title_id": string;
                    "updated_at": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "in_watchlist"?: boolean;
                    "is_following"?: boolean;
                    "title_id": string;
                    "updated_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "in_watchlist"?: boolean;
                    "is_following"?: boolean;
                    "title_id"?: string;
                    "updated_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "collection_states_title_id_fkey";
                        columns: [
                            "title_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "titles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "collection_states_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "episode_ratings": {
                Row: {
                    "created_at": string;
                    "episode_number": number;
                    "score": number;
                    "season_id": string;
                    "title_id": string;
                    "updated_at": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "episode_number": number;
                    "score": number;
                    "season_id": string;
                    "title_id": string;
                    "updated_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "episode_number"?: number;
                    "score"?: number;
                    "season_id"?: string;
                    "title_id"?: string;
                    "updated_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "episode_ratings_title_id_fkey";
                        columns: [
                            "title_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "titles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "episode_ratings_title_id_season_id_fkey";
                        columns: [
                            "title_id",
                            "season_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "title_seasons";
                        referencedColumns: [
                            "title_id",
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "episode_ratings_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "favorites": {
                Row: {
                    "created_at": string;
                    "title_id": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "title_id": string;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "title_id"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "favorites_title_id_fkey";
                        columns: [
                            "title_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "titles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "favorites_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "friendships": {
                Row: {
                    "addressee_id": string;
                    "created_at": string;
                    "requester_id": string;
                    "responded_at": string | null;
                    "status": string;
                };
                ComputedFields: never;
                Insert: {
                    "addressee_id": string;
                    "created_at"?: string;
                    "requester_id": string;
                    "responded_at"?: string | null;
                    "status"?: string;
                };
                Update: {
                    "addressee_id"?: string;
                    "created_at"?: string;
                    "requester_id"?: string;
                    "responded_at"?: string | null;
                    "status"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "friendships_addressee_id_fkey";
                        columns: [
                            "addressee_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "friendships_requester_id_fkey";
                        columns: [
                            "requester_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "list_items": {
                Row: {
                    "created_at": string;
                    "list_id": string;
                    "position": number;
                    "title_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "list_id": string;
                    "position"?: number;
                    "title_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "list_id"?: string;
                    "position"?: number;
                    "title_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "list_items_list_id_fkey";
                        columns: [
                            "list_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "lists";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "list_items_title_id_fkey";
                        columns: [
                            "title_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "titles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "list_members": {
                Row: {
                    "created_at": string;
                    "list_id": string;
                    "role": string;
                    "status": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "list_id": string;
                    "role"?: string;
                    "status"?: string;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "list_id"?: string;
                    "role"?: string;
                    "status"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "list_members_list_id_fkey";
                        columns: [
                            "list_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "lists";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "list_members_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "list_updates": {
                Row: {
                    "list_id": string;
                    "version": number;
                };
                ComputedFields: never;
                Insert: {
                    "list_id": string;
                    "version"?: number;
                };
                Update: {
                    "list_id"?: string;
                    "version"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "list_updates_list_id_fkey";
                        columns: [
                            "list_id"
                        ];
                        isOneToOne: true;
                        referencedRelation: "lists";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "lists": {
                Row: {
                    "cover_path": string | null;
                    "created_at": string;
                    "description": string;
                    "id": string;
                    "name": string;
                    "owner_id": string;
                    "updated_at": string;
                };
                ComputedFields: never;
                Insert: {
                    "cover_path"?: string | null;
                    "created_at"?: string;
                    "description"?: string;
                    "id"?: string;
                    "name": string;
                    "owner_id": string;
                    "updated_at"?: string;
                };
                Update: {
                    "cover_path"?: string | null;
                    "created_at"?: string;
                    "description"?: string;
                    "id"?: string;
                    "name"?: string;
                    "owner_id"?: string;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "lists_owner_id_fkey";
                        columns: [
                            "owner_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "profiles": {
                Row: {
                    "avatar_path": string | null;
                    "banner_path": string | null;
                    "created_at": string;
                    "display_name": string;
                    "id": string;
                    "updated_at": string;
                    "username": string;
                };
                ComputedFields: never;
                Insert: {
                    "avatar_path"?: string | null;
                    "banner_path"?: string | null;
                    "created_at"?: string;
                    "display_name": string;
                    "id": string;
                    "updated_at"?: string;
                    "username": string;
                };
                Update: {
                    "avatar_path"?: string | null;
                    "banner_path"?: string | null;
                    "created_at"?: string;
                    "display_name"?: string;
                    "id"?: string;
                    "updated_at"?: string;
                    "username"?: string;
                };
                Relationships: [
                ];
            };
            "push_deliveries": {
                Row: {
                    "event_key": string;
                    "sent_at": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "event_key": string;
                    "sent_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "event_key"?: string;
                    "sent_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "push_deliveries_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "push_subscriptions": {
                Row: {
                    "auth": string;
                    "created_at": string;
                    "endpoint": string;
                    "episodes": boolean;
                    "friends": boolean;
                    "id": string;
                    "language": string;
                    "lists": boolean;
                    "p256dh": string;
                    "premieres": boolean;
                    "time_zone": string;
                    "timing": NonNullable<Json>;
                    "title_timing": NonNullable<Json>;
                    "updated_at": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "auth": string;
                    "created_at"?: string;
                    "endpoint": string;
                    "episodes"?: boolean;
                    "friends"?: boolean;
                    "id"?: string;
                    "language"?: string;
                    "lists"?: boolean;
                    "p256dh": string;
                    "premieres"?: boolean;
                    "time_zone"?: string;
                    "timing"?: NonNullable<Json>;
                    "title_timing"?: NonNullable<Json>;
                    "updated_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "auth"?: string;
                    "created_at"?: string;
                    "endpoint"?: string;
                    "episodes"?: boolean;
                    "friends"?: boolean;
                    "id"?: string;
                    "language"?: string;
                    "lists"?: boolean;
                    "p256dh"?: string;
                    "premieres"?: boolean;
                    "time_zone"?: string;
                    "timing"?: NonNullable<Json>;
                    "title_timing"?: NonNullable<Json>;
                    "updated_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "push_subscriptions_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "ratings": {
                Row: {
                    "created_at": string;
                    "id": string;
                    "score": number;
                    "season_id": string | null;
                    "title_id": string;
                    "updated_at": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "id"?: string;
                    "score": number;
                    "season_id"?: string | null;
                    "title_id": string;
                    "updated_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "id"?: string;
                    "score"?: number;
                    "season_id"?: string | null;
                    "title_id"?: string;
                    "updated_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "ratings_title_id_fkey";
                        columns: [
                            "title_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "titles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "ratings_title_id_season_id_fkey";
                        columns: [
                            "title_id",
                            "season_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "title_seasons";
                        referencedColumns: [
                            "title_id",
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "ratings_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "recommendation_cache": {
                Row: {
                    "created_at": string;
                    "expires_at": string;
                    "history_hash": string;
                    "payload": NonNullable<Json>;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "expires_at": string;
                    "history_hash": string;
                    "payload": NonNullable<Json>;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "expires_at"?: string;
                    "history_hash"?: string;
                    "payload"?: NonNullable<Json>;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "recommendation_cache_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "reviews": {
                Row: {
                    "body": string;
                    "created_at": string;
                    "title_id": string;
                    "updated_at": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "body": string;
                    "created_at"?: string;
                    "title_id": string;
                    "updated_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "body"?: string;
                    "created_at"?: string;
                    "title_id"?: string;
                    "updated_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "reviews_title_id_fkey";
                        columns: [
                            "title_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "titles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "reviews_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "title_seasons": {
                Row: {
                    "created_at": string;
                    "external_id": string;
                    "id": string;
                    "metadata": NonNullable<Json>;
                    "name": string;
                    "provider": string;
                    "season_number": number | null;
                    "title_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "external_id": string;
                    "id"?: string;
                    "metadata"?: NonNullable<Json>;
                    "name": string;
                    "provider": string;
                    "season_number"?: number | null;
                    "title_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "external_id"?: string;
                    "id"?: string;
                    "metadata"?: NonNullable<Json>;
                    "name"?: string;
                    "provider"?: string;
                    "season_number"?: number | null;
                    "title_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "title_seasons_title_id_fkey";
                        columns: [
                            "title_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "titles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "titles": {
                Row: {
                    "created_at": string;
                    "external_id": string;
                    "id": string;
                    "media_type": string;
                    "metadata": NonNullable<Json>;
                    "name": string;
                    "provider": string;
                    "rating_mode": string;
                    "updated_at": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "external_id": string;
                    "id"?: string;
                    "media_type": string;
                    "metadata"?: NonNullable<Json>;
                    "name": string;
                    "provider": string;
                    "rating_mode": string;
                    "updated_at"?: string;
                };
                Update: {
                    "created_at"?: string;
                    "external_id"?: string;
                    "id"?: string;
                    "media_type"?: string;
                    "metadata"?: NonNullable<Json>;
                    "name"?: string;
                    "provider"?: string;
                    "rating_mode"?: string;
                    "updated_at"?: string;
                };
                Relationships: [
                ];
            };
        };
        Views: {
            [_ in never]: never;
        };
        Functions: {
            "catalog_provider_backoff": {
                Args: {
                    "p_provider": string;
                    "p_seconds": number;
                };
                Returns: undefined;
            };
            "catalog_take_budget": {
                Args: {
                    "p_bucket": string;
                };
                Returns: number;
            };
            "create_personal_list": {
                Args: {
                    "p_description": string;
                    "p_id": string;
                    "p_name": string;
                    "p_titles"?: (string)[];
                };
                Returns: undefined;
            };
            "get_friend_ratings": {
                Args: {
                    "p_user": string;
                };
                Returns: Json;
            };
            "get_friends": {
                Args: Record<PropertyKey, never>;
                Returns: Json;
            };
            "get_list_access": {
                Args: Record<PropertyKey, never>;
                Returns: Json;
            };
            "get_list_detail": {
                Args: {
                    "p_list": string;
                };
                Returns: Json;
            };
            "get_title_social": {
                Args: {
                    "p_title": string;
                };
                Returns: Json;
            };
            "invite_to_list": {
                Args: {
                    "p_list": string;
                    "p_role"?: string;
                    "p_username": string;
                };
                Returns: undefined;
            };
            "push_candidates": {
                Args: Record<PropertyKey, never>;
                Returns: Json;
            };
            "recommendations_take_budget": {
                Args: {
                    "p_user": string;
                };
                Returns: number;
            };
            "register_catalog_title": {
                Args: {
                    "p_item": Json;
                };
                Returns: Json;
            };
            "remove_friend": {
                Args: {
                    "p_user": string;
                };
                Returns: undefined;
            };
            "request_friend": {
                Args: {
                    "p_username": string;
                };
                Returns: string;
            };
            "request_friend_by_id": {
                Args: {
                    "p_user": string;
                };
                Returns: string;
            };
            "respond_friend": {
                Args: {
                    "p_accept": boolean;
                    "p_user": string;
                };
                Returns: undefined;
            };
            "save_push_subscription": {
                Args: {
                    "p_auth": string;
                    "p_endpoint": string;
                    "p_episodes": boolean;
                    "p_friends"?: boolean;
                    "p_language": string;
                    "p_lists": boolean;
                    "p_p256dh": string;
                    "p_premieres": boolean;
                    "p_time_zone": string;
                    "p_timing"?: Json;
                    "p_title_timing"?: Json;
                };
                Returns: undefined;
            };
            "save_review": {
                Args: {
                    "p_body": string;
                    "p_title": string;
                };
                Returns: undefined;
            };
            "search_people": {
                Args: {
                    "p_query": string;
                };
                Returns: Json;
            };
            "set_episode_rating": {
                Args: {
                    "p_episode": number;
                    "p_score"?: number;
                    "p_season": string;
                    "p_title": string;
                };
                Returns: undefined;
            };
            "set_list_item": {
                Args: {
                    "p_list": string;
                    "p_selected": boolean;
                    "p_title": string;
                };
                Returns: undefined;
            };
            "set_personal_rating": {
                Args: {
                    "p_score"?: number;
                    "p_season"?: string;
                    "p_title": string;
                };
                Returns: undefined;
            };
            "update_own_banner": {
                Args: {
                    "p_banner"?: string;
                };
                Returns: string;
            };
            "update_own_profile": {
                Args: {
                    "p_avatar"?: string;
                    "p_change_avatar"?: boolean;
                    "p_name": string;
                    "p_username": string;
                };
                Returns: {
                    "avatar_path": string | null;
                    "banner_path": string | null;
                    "created_at": string;
                    "display_name": string;
                    "id": string;
                    "updated_at": string;
                    "username": string;
                };
                SetofOptions: {
                    from: "*";
                    to: "profiles";
                    isOneToOne: true;
                    isSetofReturn: false;
                };
            };
            "username_available": {
                Args: {
                    "candidate": string;
                };
                Returns: boolean;
            };
        };
        Enums: {
            [_ in never]: never;
        };
        CompositeTypes: {
            [_ in never]: never;
        };
    };
};
type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];
export type Tables<DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"]) : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
    Row: infer R;
} ? R : never : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
    Row: infer R;
} ? R : never : never;
export type TablesInsert<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Insert: infer I;
} ? I : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Insert: infer I;
} ? I : never : never;
export type TablesUpdate<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Update: infer U;
} ? U : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Update: infer U;
} ? U : never : never;
export type Enums<DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | {
    schema: keyof DatabaseWithoutInternals;
}, EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"] : never = never> = DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName] : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions] : never;
export type CompositeTypes<PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | {
    schema: keyof DatabaseWithoutInternals;
}, CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"] : never = never> = PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName] : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions] : never;
export const Constants = {
    "public": {
        Enums: {}
    }
} as const;

export const Auth = Object.freeze({
    LoginAccount: 'LOGIN_ACCOUNT',
    AccountLoggedIn: 'ACCOUNT_LOGGEDIN'
});

export const Api = Object.freeze({
    ApiFailure: 'API_FAILURE',
    ApiLoaded: 'API_LOADED',
    ApiLoading: 'API_LOADING',
    ClearApiStatus: 'CLEAR_API_STATUS'
});

export const Decks = Object.freeze({
    RequestDeck: 'REQUEST_DECK',
    DeckReceived: 'RECEIVE_DECK',
    SaveDeck: 'SAVE_DECK',
    DeckSaved: 'DECK_SAVED',
    DeleteDeck: 'DELETE_DECK',
    DeckDeleted: 'DECK_DELETED',
    RequestDecks: 'REQUEST_DECKS',
    DecksReceived: 'DECKS_RECEIVED',
    ImportDeck: 'IMPORT_DECK',
    DeckImported: 'DECK_IMPORTED',
    ResyncDeck: 'RESYNC_DECK',
    DeckResynced: 'DECK_RESYNCED',
    FaveDeck: 'FAVE_DECK',
    DeckFaved: 'DECK_FAVED',
    RequestDeckTags: 'REQUEST_DECK_TAGS',
    DeckTagsReceived: 'DECK_TAGS_RECEIVED',
    SetDeckTags: 'SET_DECK_TAGS',
    DeckTagsSet: 'DECK_TAGS_SET',
    LinkDeck: 'LINK_DECK',
    DeckLinked: 'DECK_LINKED',
    ShareDeck: 'SHARE_DECK',
    DeckShared: 'DECK_SHARED',
    RequestDeckShares: 'REQUEST_DECK_SHARES',
    DeckSharesReceived: 'DECK_SHARES_RECEIVED',
    DeleteDeckShare: 'DELETE_DECK_SHARE',
    DeckShareDeleted: 'DECK_SHARE_DELETED',
    RequestSharedDeck: 'REQUEST_SHARED_DECK',
    SharedDeckReceived: 'SHARED_DECK_RECEIVED',
    PublishDeck: 'PUBLISH_DECK',
    DeckPublished: 'DECK_PUBLISHED',
    HideDeckOwner: 'HIDE_DECK_OWNER',
    DeckOwnerHidden: 'DECK_OWNER_HIDDEN',
    RequestPublishedDecks: 'REQUEST_PUBLISHED_DECKS',
    PublishedDecksReceived: 'PUBLISHED_DECKS_RECEIVED',
    RequestDeckLike: 'REQUEST_DECK_LIKE',
    DeckLikeReceived: 'DECK_LIKE_RECEIVED',
    LikeDeck: 'LIKE_DECK',
    DeckLiked: 'DECK_LIKED',
    UnlikeDeck: 'UNLIKE_DECK',
    DeckUnliked: 'DECK_UNLIKED',
    RequestLikedDecks: 'REQUEST_LIKED_DECKS',
    LikedDecksReceived: 'LIKED_DECKS_RECEIVED',
    RemovePublishedDeck: 'REMOVE_PUBLISHED_DECK',
    PublishedDeckRemoved: 'PUBLISHED_DECK_REMOVED',
    RequestTrendingDeck: 'REQUEST_TRENDING_DECK',
    TrendingDeckReceived: 'TRENDING_DECK_RECEIVED',
    PinDeck: 'PIN_DECK',
    DeckPinned: 'DECK_PINNED',
    UnpinDeck: 'UNPIN_DECK',
    DeckUnpinned: 'DECK_UNPINNED'
});

export const UserAction = Object.freeze({
    RequestBlocklist: 'REQUEST_BLOCKLIST',
    ReceiveBlocklist: 'RECEIVE_BLOCKLIST',
    AddBlocklist: 'ADD_BLOCKLIST',
    BlocklistAdded: 'BLOCKLIST_ADDED',
    DeleteBlockList: 'DELETE_BLOCKLIST',
    BlocklistDeleted: 'BLOCKLIST_DELETED'
});

export const Account = Object.freeze({
    ActivateAccount: 'ACTIVATE_ACCOUNT',
    AccountActivated: 'ACCOUNT_ACTIVATED',
    ForgotPasswordRequest: 'FORGOT_PASSWORD_REQUEST',
    ForgotPasswordResponse: 'FORGOT_PASSWORD_RESPONSE'
});

export const Admin = Object.freeze({
    FindUser: 'ADMIN_FINDUSER',
    UserFound: 'ADMIN_USERFOUND',
    SaveUser: 'SAVE_USER',
    UserSaved: 'USER_SAVED'
});

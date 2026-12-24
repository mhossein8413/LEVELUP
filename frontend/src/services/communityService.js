import api from "./api";

function getApiRoot() {
  const baseURL = (api.defaults.baseURL || "").replace(/\/+$/, "");

  return baseURL.replace(/\/(?:accounts\/)?api\/v1$/i, "");
}

const COMMUNITY_API = `${getApiRoot()}/community/api/v1`;

function url(path = "") {
  return `${COMMUNITY_API}/${path.replace(/^\/+/, "")}`;
}

const communityService = {
  async getOverview() {
    const response = await api.get(url("overview/"));
    return response.data;
  },

  async updatePresence() {
    const response = await api.post(url("presence/heartbeat/"));
    return response.data;
  },

  async getFriends(params = {}) {
    const response = await api.get(url("friends/"), { params });
    return response.data;
  },

  async searchUsers(query, params = {}) {
    const response = await api.get(url("users/search/"), {
      params: { q: query, ...params },
    });
    return response.data;
  },

  async getFriendRequests() {
    const response = await api.get(url("friend-requests/"));
    return response.data;
  },

  async sendFriendRequest(identifier) {
    const response = await api.post(url("friend-requests/"), { identifier });
    return response.data;
  },

  async respondFriendRequest(requestId, action) {
    const response = await api.post(
      url(`friend-requests/${requestId}/${action}/`)
    );
    return response.data;
  },

  async removeFriend(friendId) {
    const response = await api.delete(url(`friends/${friendId}/`));
    return response.data;
  },

  async getMyGroups(params = {}) {
    const response = await api.get(url("groups/"), { params });
    return response.data;
  },

  async createGroup(payload) {
    const response = await api.post(url("groups/"), payload);
    return response.data;
  },

  async exploreGroups(params = {}) {
    const response = await api.get(url("groups/explore/"), { params });
    return response.data;
  },

  async joinGroup(groupId) {
    const response = await api.post(url(`groups/${groupId}/join/`));
    return response.data;
  },

  async leaveGroup(groupId) {
    const response = await api.post(url(`groups/${groupId}/leave/`));
    return response.data;
  },

  async getGroupInvitations(params = {}) {
    const response = await api.get(url("group-invitations/"), { params });
    return response.data;
  },

  async respondGroupInvitation(membershipId, action) {
    const response = await api.post(
      url(`group-invitations/${membershipId}/${action}/`)
    );
    return response.data;
  },


  async getGroupDetail(groupId) {
    const response = await api.get(url(`groups/${groupId}/`));
    return response.data;
  },

  async getGroupMembers(groupId, params = {}) {
    const response = await api.get(url(`groups/${groupId}/members/`), { params });
    return response.data;
  },

  async getGroupMessages(groupId, params = {}) {
    const response = await api.get(url(`groups/${groupId}/messages/`), { params });
    return response.data;
  },

  async sendGroupMessage(groupId, body) {
    const response = await api.post(url(`groups/${groupId}/messages/`), { body });
    return response.data;
  },

  async updateGroupMessage(groupId, messageId, body) {
    const response = await api.patch(url(`groups/${groupId}/messages/${messageId}/`), { body });
    return response.data;
  },

  async deleteGroupMessage(groupId, messageId) {
    const response = await api.delete(url(`groups/${groupId}/messages/${messageId}/`));
    return response.data;
  },

  async inviteFriendToGroup(groupId, friendId) {
    const response = await api.post(url(`groups/${groupId}/invitations/`), {
      friend_id: friendId,
    });
    return response.data;
  },
};

export default communityService;

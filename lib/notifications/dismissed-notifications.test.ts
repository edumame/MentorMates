import {
  dismissNotificationId,
  MAX_DISMISSED_NOTIFICATIONS,
  readDismissedNotificationIds,
  subscribeToDismissedNotifications,
} from "./dismissed-notifications";

beforeEach(() => {
  window.localStorage.clear();
  jest.restoreAllMocks();
});

describe("dismissed notifications", () => {
  it("starts empty and remembers dismissed ids per user", () => {
    expect(readDismissedNotificationIds("u1")).toEqual([]);
    dismissNotificationId("u1", "a");
    dismissNotificationId("u1", "b");
    expect(readDismissedNotificationIds("u1")).toEqual(["a", "b"]);
    // Another account on the same browser is unaffected.
    expect(readDismissedNotificationIds("u2")).toEqual([]);
  });

  it("does not store duplicates or blank input", () => {
    dismissNotificationId("u1", "a");
    dismissNotificationId("u1", "a");
    dismissNotificationId("u1", "");
    dismissNotificationId("", "x");
    expect(readDismissedNotificationIds("u1")).toEqual(["a"]);
  });

  it("caps the list, dropping the oldest ids", () => {
    for (let i = 0; i <= MAX_DISMISSED_NOTIFICATIONS; i += 1) dismissNotificationId("u1", `n${i}`);
    const ids = readDismissedNotificationIds("u1");
    expect(ids).toHaveLength(MAX_DISMISSED_NOTIFICATIONS);
    expect(ids[0]).toBe("n1");
    expect(ids[ids.length - 1]).toBe(`n${MAX_DISMISSED_NOTIFICATIONS}`);
  });

  it.each(["not json", '{"a":1}', "null"])("treats a corrupted value (%s) as nothing dismissed", (raw) => {
    window.localStorage.setItem("mentormates:dismissed-notifications:u1", raw);
    expect(readDismissedNotificationIds("u1")).toEqual([]);
  });

  it("ignores non-string entries", () => {
    window.localStorage.setItem("mentormates:dismissed-notifications:u1", '["a", 3, null]');
    expect(readDismissedNotificationIds("u1")).toEqual(["a"]);
  });

  it("notifies subscribers of the same user only, until unsubscribed", () => {
    const mine = jest.fn();
    const theirs = jest.fn();
    const unsubscribe = subscribeToDismissedNotifications("u1", mine);
    subscribeToDismissedNotifications("u2", theirs);

    dismissNotificationId("u1", "a");
    expect(mine).toHaveBeenCalledWith(["a"]);
    expect(theirs).not.toHaveBeenCalled();

    unsubscribe();
    dismissNotificationId("u1", "b");
    expect(mine).toHaveBeenCalledTimes(1);
  });

  it("still notifies mounted bells when storage is unavailable", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    const listener = jest.fn();
    subscribeToDismissedNotifications("u1", listener);
    expect(() => dismissNotificationId("u1", "a")).not.toThrow();
    expect(listener).toHaveBeenCalledWith(["a"]);
  });
});

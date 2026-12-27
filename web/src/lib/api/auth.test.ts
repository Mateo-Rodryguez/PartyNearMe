import { describe, expect, it } from "vitest";
import { authMessage, ownGoogleSignIn } from "./auth.js";

describe("authMessage", () => {
  it("turns Supabase errors into plain words", () => {
    expect(
      authMessage({ error_description: "Invalid login credentials" }),
    ).toBe("Wrong email or password");
    expect(authMessage({ msg: "Email not confirmed" })).toMatch(
      /Confirm your email/,
    );
    expect(authMessage({ message: "Password too short" })).toBe(
      "Password too short",
    );
    expect(authMessage(null)).toBe("Sign-in failed");
  });
});

describe("ownGoogleSignIn", () => {
  it("is only used where Google answers to: meetbry.com", () => {
    expect(ownGoogleSignIn("https://meetbry.com")).toBe(true);
    expect(ownGoogleSignIn("https://partynearme.pages.dev")).toBe(false);
    expect(ownGoogleSignIn("http://localhost:5173")).toBe(false);
  });
});

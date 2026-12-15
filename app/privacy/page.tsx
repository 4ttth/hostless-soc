import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/shared/legal-page";

export const metadata: Metadata = { title: "Privacy Policy · Hostless" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={
        <p>
          Hostless places people into small local groups run by an AI host. This policy explains what personal information we
          store, including photos and whether faces in them are blurred, why we store it, who processes it, and how you can delete
          it. We handle personal information in line with the Philippine Data Privacy Act of 2012 (Republic Act No. 10173).
        </p>
      }
    >
      <section>
        <h2>1. What we store</h2>
        <ul>
          <li>
            <strong>Account:</strong> your name, email address and password (stored only as a secure hash by our sign-in system),
            and your sign-in sessions.
          </li>
          <li>
            <strong>Profile:</strong> your display name, short bio, city, interests, the times you are usually free, and your photo
            blur preference.
          </li>
          <li>
            <strong>What you do in groups:</strong> your messages, poll votes, RSVPs, replies to plan ideas, meetup check-ins and
            feedback, and reports you file.
          </li>
          <li>
            <strong>Photos:</strong> photos you share, the face positions found in them, who was tagged, and whether each face is
            blurred (see section 3).
          </li>
          <li>
            <strong>Notifications:</strong> your email and notification settings and, if you allow them, your browser&apos;s push
            notification subscription.
          </li>
          <li>
            <strong>Activity and safety records:</strong> in-app usage events, the AI host&apos;s actions with the reason it gave
            for each, and safety flags on messages.
          </li>
        </ul>
        <p>We only store your city, never your exact location or home address, and we never ask for payment details.</p>
      </section>

      <section>
        <h2>2. Why we use it</h2>
        <ul>
          <li>To match you with a group by interests, city and free time, and to run that group.</li>
          <li>To let the AI host welcome you, answer you, plan meetups at public places and send reminders.</li>
          <li>To keep members safe: holding scam or harmful messages, reviewing reports and blurring faces.</li>
          <li>To keep the service working, limit AI spending and fix problems.</li>
        </ul>
        <p>We don&apos;t sell your personal information and we don&apos;t use it for advertising.</p>
      </section>

      <section>
        <h2>3. Photos and face blurring</h2>
        <ul>
          <li>
            When you share a photo, we store the original privately and detect the faces in it. We store each face&apos;s position
            and outline shape so we can blur it. We don&apos;t use face recognition and we don&apos;t create biometric templates:
            people are matched to faces only when the uploader tags them.
          </li>
          <li>
            Group members only ever see a processed copy. In it, the faces of members who chose to be blurred, and of anyone not
            tagged as a group member, are blurred. The original is shown only to the person who shared it, while they tag faces.
          </li>
          <li>
            <strong>If you choose to be blurred, your face is blurred in storage too.</strong> As soon as a photo you are tagged in
            is processed, your face is blurred in the stored original as well as in the shared copy, so no unblurred copy of your
            face is kept. If you turn on blurring later, photos you are already tagged in are blurred again in the same way.
          </li>
          <li>
            For every photo we record whether faces were blurred: for each face whether it is blurred, for the photo whether its
            shared copy has blurred faces, and whether faces were blurred in the stored original.
          </li>
          <li>
            Blurring in the stored original is permanent: if you turn blurring off later, faces already blurred there stay blurred.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Who processes your information</h2>
        <p>We use these service providers, only to run Hostless:</p>
        <ul>
          <li>
            <strong>Cloudflare:</strong> hosting, our database, photo and media storage, and sending emails.
          </li>
          <li>
            <strong>Anthropic (Claude):</strong> the AI host&apos;s replies and planning, safety checks on messages, reviews of
            reports, and finding public venues through web search. Recent group messages and the profiles of group members are sent
            to it for these tasks.
          </li>
          <li>
            <strong>Meta (Muse and SAM models):</strong> a backup for the AI host, generating group banners and meetup invite
            images, and finding faces in shared photos so they can be blurred.
          </li>
          <li>
            <strong>Your browser&apos;s push service:</strong> delivering notifications, if you turn them on.
          </li>
        </ul>
        <p>These providers may process information outside the Philippines.</p>
      </section>

      <section>
        <h2>5. Who can see what</h2>
        <ul>
          <li>Members of your groups see your display name, bio, interests, messages, votes and RSVPs, and shared photos (processed copies only).</li>
          <li>Messages held for safety review are visible only to their sender until they are reviewed.</li>
          <li>A small Hostless team can open the admin console to review reports, safety incidents and AI activity.</li>
        </ul>
      </section>

      <section>
        <h2>6. How long we keep it</h2>
        <ul>
          <li>We keep your information while your account exists.</li>
          <li>When a group is deleted, its photos, banner and invite images are deleted from storage.</li>
          <li>
            When you delete your account, we delete it as described in section 7 right away. Copies may remain in our database
            provider&apos;s backups for up to 30 days before they are overwritten.
          </li>
        </ul>
      </section>

      <section>
        <h2>7. Deleting your account</h2>
        <p>
          You can delete your account at any time from{" "}
          <Link href="/settings/account">Account settings</Link>. Deleting it:
        </p>
        <ul>
          <li>removes your profile, messages, votes, RSVPs, plan replies, check-ins, feedback, reports and group memberships;</li>
          <li>deletes the photos you shared, both the originals and the shared copies;</li>
          <li>blurs your face permanently, in the stored originals too, in photos other members shared;</li>
          <li>deletes your sign-in, sessions, notification settings, push subscriptions and usage events.</li>
        </ul>
        <p>Groups you started stay for their other members.</p>
      </section>

      <section>
        <h2>8. Your rights</h2>
        <p>
          Under the Data Privacy Act you have the right to be informed, to access your personal information, to correct it, to
          object to its processing, to have it deleted, and to data portability. You can edit your profile and photo blur preference
          at any time in your profile, and delete your account in Account settings. For any other request, contact us (section 9).
          You can also file a complaint with the National Privacy Commission (privacy.gov.ph).
        </p>
      </section>

      <section>
        <h2>9. Contact and changes</h2>
        <p>
          Hostless is built by team ssecka.tech. For privacy questions or requests, contact the Hostless team through the app. If we
          change this policy, we will update the date above, and tell you in the app about important changes.
        </p>
      </section>
    </LegalPage>
  );
}

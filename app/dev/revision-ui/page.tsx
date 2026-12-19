import type { Metadata } from "next";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { ProfileSocialBar } from "@/components/profile/ProfileSocialBar";
import { ProjectBlock } from "@/components/blocks/ProjectBlock";
import { TasteBoardEditor } from "@/components/taste/TasteBoardEditor";
import { blankSuggestionBlock } from "@/lib/taste-master";

export const metadata: Metadata = {
  title: "Revisión de UI",
  robots: { index: false, follow: false },
};

const accent = "#C8FF00";

export default function RevisionUiPage() {
  const project = blankSuggestionBlock("project", 0);
  return (
    <main className="min-h-screen bg-[var(--bg)] px-4 py-6 text-white md:px-10">
      <ProfileHeader username="ada" accentColor={accent} currentUserId="local" />
      <ProfileSocialBar
        profileId="local"
        isFollowing={false}
        followersCount={128}
        followingCount={36}
        nominationsCount={4}
        builderScore={860}
        accentColor={accent}
        showFollowButton={false}
        isEnabledSocialNetwork
      />
      <div className="huevsite-grid mx-auto mt-8 max-w-5xl">
        <div className="col-span-2 row-span-2">
          <ProjectBlock
            accentColor={accent}
            data={{
              id: "p1",
              type: "project",
              order: 0,
              col_span: 1,
              row_span: 2,
              visible: true,
              title: "Señales",
              description: "Un tablero para ver qué está vivo.",
              link: "https://senales.example",
              stack: ["Next"],
              display: "media",
              status: "launched",
              imageUrl: "/opengraph-image.png",
            }}
          />
        </div>
        <div className="col-span-2 row-span-2">
          <ProjectBlock
            accentColor={accent}
            data={{
              id: "p2",
              type: "project",
              order: 1,
              col_span: 1,
              row_span: 2,
              visible: true,
              title: "Sin foto, con link",
              description: "",
              link: "https://huevsite.io/ada",
              stack: [],
              display: "media",
              status: "building",
            }}
          />
        </div>
      </div>
      <div className="mt-10 border-t border-white/10 pt-6">
        <TasteBoardEditor
          username="ada"
          displayName="Ada"
          accentColor={accent}
          initial={[project]}
        />
      </div>
    </main>
  );
}

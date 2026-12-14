import { Footer } from "@/components/layout/Footer";
import { PublicNavbarOffset } from "@/components/layout/PublicNavbarOffset";
import ResourcesLayout from "@/components/resources/resourcesLayout";

export default function Resources() {
  return (
    <PublicNavbarOffset className="min-h-screen bg-gray-50 text-center">
      <div className="text-center mb-12 pt-10">
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-blue-900">
          Resources
        </h1>
        <p className="mt-2 text-gray-600">
          Check out these resources to help you get started with your projects.
        </p>
      </div>

      <div className="pb-24">
        <ResourcesLayout/>
      </div>

      <Footer />
    </PublicNavbarOffset>
  );
}

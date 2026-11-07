<template>
  <NxLayout kind="security" :preheader="t('social-unlinked.preheader', { provider: placeholder('provider') })" :reason="t('social-unlinked.reason', { provider: placeholder('provider'), brand: brand.name })">
    <NxTypography variant="headline-small">{{ t('social-unlinked.title', { provider: placeholder('provider') }) }}</NxTypography>
    <NxTypography>{{ t('common.greeting', { name: placeholder('name') }) }}</NxTypography>
    <NxAlert variant="security" :title="t('social-unlinked.banner', { provider: placeholder('provider'), when: placeholder('when') })" />
    <NxTypography>{{ t('social-unlinked.body', { brand: brand.name }) }} {{ t('presets.not-you') }}</NxTypography>
    <NxButton :href="placeholder('link')">{{ t('social-unlinked.action') }}</NxButton>
    <Spacer class="h-6" />
    <NxTypography variant="body-small" class="text-muted-foreground nx-dark-text-muted-foreground">
      {{ t('presets.link-fallback') }}
      <NxLink :href="placeholder('link')">{{ placeholder('link') }}</NxLink>
    </NxTypography>
  </NxLayout>
</template>

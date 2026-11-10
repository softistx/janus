<template>
  <NxLayout kind="success" :preheader="placeholder('preheader', t('social-linked.preheader', { provider: placeholder('provider') }))" :reason="t('social-linked.reason', { provider: placeholder('provider'), brand: brand.name })">
    <NxTypography variant="headline-small">{{ t('social-linked.title', { provider: placeholder('provider') }) }}</NxTypography>
    <NxTypography>{{ t('common.greeting', { name: placeholder('name') }) }}</NxTypography>
    <NxTypography>{{ t('social-linked.banner', { provider: placeholder('provider'), when: placeholder('when') }) }}</NxTypography>
    <NxTypography>{{ t('social-linked.body', { brand: brand.name }) }}</NxTypography>
    <NxAlert variant="security" :lead="has('presets.not-you-lead') ? t('presets.not-you-lead') : undefined" :description="has('presets.not-you-lead') ? t('presets.not-you-action') : t('presets.not-you')" />
    <NxButton :href="placeholder('link')">{{ t('social-linked.action') }}</NxButton>
    <Spacer class="h-6" />
    <NxTypography variant="body-small" class="text-muted-foreground nx-dark-text-muted-foreground">
      {{ t('presets.link-fallback') }}
      <NxLink :href="placeholder('link')">{{ placeholder('link') }}</NxLink>
    </NxTypography>
  </NxLayout>
</template>
